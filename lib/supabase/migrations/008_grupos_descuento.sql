-- Grupos de descuento por cantidad
-- Un grupo reúne varias categorías (raíz o subcategoría; las subcategorías entran solas).
-- Las unidades del pedido se suman entre TODAS las categorías del grupo y se aplica el mayor escalón.
-- El origen sale de la moneda del producto: ARS = Nacional, USD = Importado.
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez).

create table if not exists grupos_descuento (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists grupo_categorias (
  grupo_id uuid not null references grupos_descuento on delete cascade,
  categoria_id uuid not null references categorias on delete restrict,
  primary key (grupo_id, categoria_id)
);

-- Cada escalón (regla) pertenece a un grupo. Las reglas viejas (sin grupo) dejan de aplicarse.
alter table reglas_descuento add column if not exists grupo_id uuid references grupos_descuento on delete cascade;
alter table reglas_descuento alter column categoria_raiz_id drop not null;
create index if not exists idx_reglas_grupo on reglas_descuento (grupo_id);

-- Lectura para usuarios con sesión (el cálculo del pedido corre con su sesión); escribe solo el servidor
alter table grupos_descuento enable row level security;
alter table grupo_categorias enable row level security;
drop policy if exists "leer grupos" on grupos_descuento;
create policy "leer grupos" on grupos_descuento for select to authenticated using (true);
drop policy if exists "leer grupo categorias" on grupo_categorias;
create policy "leer grupo categorias" on grupo_categorias for select to authenticated using (true);

-- Categorías de un grupo, incluyendo todas sus subcategorías
create or replace function public.categorias_de_grupo(p_grupo uuid)
returns setof uuid language sql stable as $$
  with recursive sub as (
    select gc.categoria_id as id from grupo_categorias gc where gc.grupo_id = p_grupo
    union
    select c.id from categorias c join sub s on c.parent_id = s.id
  )
  select id from sub;
$$;

create or replace function public.calcular_pedido(p_cliente_id uuid, p_items jsonb)
returns jsonb
language plpgsql
as $function$
declare
  v_dto_cliente numeric;
  v_moneda moneda_t;
  v_subtotal_bruto numeric := 0;
  v_dto_cliente_monto numeric := 0;
  v_subtotal_final numeric := 0;
  v_iva numeric := 0;
  v_total numeric := 0;
  v_items_calc jsonb := '[]'::jsonb;
  v_item record;
  v_dto_cant numeric;
  v_item_origen text;
begin
  -- Validar cliente
  select descuento_pct into v_dto_cliente
  from clientes where id = p_cliente_id and activo;
  if not found then raise exception 'Cliente inexistente o inactivo'; end if;

  -- Validar moneda única
  select distinct p.moneda into v_moneda
  from jsonb_array_elements(p_items) i
  join productos p on p.id = (i->>'producto_id')::uuid
  where p.activo;

  if (select count(distinct p.moneda) from jsonb_array_elements(p_items) i
      join productos p on p.id = (i->>'producto_id')::uuid) > 1 then
    raise exception 'El pedido mezcla monedas. Debe dividirse en dos pedidos.';
  end if;

  -- Procesar ítems
  for v_item in
    select p.id as producto_id, p.sku, p.nombre, p.tipo, p.origen, p.moneda,
           p.categoria_id, p.precio_neto, p.iva_pct, (i->>'cantidad')::numeric as cantidad
    from jsonb_array_elements(p_items) i
    join productos p on p.id = (i->>'producto_id')::uuid
    where p.activo
  loop
    if v_item.precio_neto is null then
      raise exception 'Producto % no tiene precio (consultar).', v_item.sku;
    end if;

    -- Origen según la moneda: pesos = Nacional, dólares = Importado
    v_item_origen := case when v_item.moneda::text = 'USD' then 'Importado' else 'Nacional' end;

    -- Mayor escalón aplicable entre los grupos que contienen la categoría del producto,
    -- SOLO si el cliente tiene habilitada la regla. Las unidades se suman entre todas las
    -- categorías del grupo (y entre ambos orígenes si el escalón es "Indistinto").
    select coalesce(max(r.descuento_pct), 0) into v_dto_cant
    from reglas_descuento r
    join cliente_reglas cr on cr.regla_id = r.id and cr.cliente_id = p_cliente_id
    join grupos_descuento g on g.id = r.grupo_id and g.activo
    where r.activo
      and (r.origen = v_item_origen or r.origen = 'Indistinto')
      and v_item.categoria_id in (select public.categorias_de_grupo(g.id))
      and r.cantidad_minima <= (
        select coalesce(sum((i2->>'cantidad')::numeric), 0)
        from jsonb_array_elements(p_items) i2
        join productos p2 on p2.id = (i2->>'producto_id')::uuid
        where p2.activo
          and p2.categoria_id in (select public.categorias_de_grupo(g.id))
          and (r.origen = 'Indistinto'
               or r.origen = case when p2.moneda::text = 'USD' then 'Importado' else 'Nacional' end)
      );

    v_items_calc := v_items_calc || jsonb_build_object(
      'producto_id', v_item.producto_id,
      'sku', v_item.sku,
      'nombre', v_item.nombre,
      'tipo', v_item.tipo,
      'origen', v_item_origen,
      'cantidad', v_item.cantidad,
      'precio_neto_snapshot', v_item.precio_neto,
      'iva_pct_snapshot', v_item.iva_pct,
      'descuento_cantidad_pct', v_dto_cant,
      'precio_neto_con_dto_cant', round(v_item.precio_neto * (1 - v_dto_cant/100), 2),
      'subtotal_neto_linea', round(v_item.precio_neto * (1 - v_dto_cant/100) * v_item.cantidad, 2)
    );

    v_subtotal_bruto := v_subtotal_bruto
      + round(v_item.precio_neto * (1 - v_dto_cant/100) * v_item.cantidad, 2);
  end loop;

  -- Descuento cliente (general) e IVA (igual que antes)
  v_dto_cliente_monto := round(v_subtotal_bruto * v_dto_cliente / 100, 2);
  v_subtotal_final := v_subtotal_bruto - v_dto_cliente_monto;

  select coalesce(sum(
    round(((item->>'subtotal_neto_linea')::numeric * (1 - v_dto_cliente/100)) * ((item->>'iva_pct_snapshot')::numeric / 100), 2)
  ),0) into v_iva
  from jsonb_array_elements(v_items_calc) item;

  v_total := v_subtotal_final + v_iva;

  return jsonb_build_object(
    'moneda', v_moneda,
    'items', v_items_calc,
    'subtotal_neto_bruto', v_subtotal_bruto,
    'descuento_cliente_pct', v_dto_cliente,
    'descuento_cliente_monto', v_dto_cliente_monto,
    'subtotal_neto_final', v_subtotal_final,
    'iva_monto', v_iva,
    'total', v_total
  );
end;
$function$;
