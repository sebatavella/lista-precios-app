-- Sugerencias de descuento por cantidad para el carrito:
-- por cada grupo (y origen) con unidades en el pedido, devuelve el próximo escalón que todavía no se alcanzó.
-- Solo considera los grupos que el cliente tiene habilitados. Ejecutar en Supabase -> SQL Editor.

create or replace function public.sugerir_descuentos(p_cliente_id uuid, p_items jsonb)
returns jsonb
language sql
stable
as $$
  with items as (
    select p.categoria_id,
           (i->>'cantidad')::numeric as cant,
           case when p.moneda::text = 'USD' then 'Importado' else 'Nacional' end as origen
    from jsonb_array_elements(p_items) i
    join productos p on p.id = (i->>'producto_id')::uuid
    where p.activo
  ),
  tiers as (
    select g.id as gid, g.nombre as grupo, r.origen, r.cantidad_minima, r.descuento_pct,
           (select coalesce(sum(it.cant), 0) from items it
             where it.categoria_id in (select public.categorias_de_grupo(g.id))
               and (r.origen = 'Indistinto' or it.origen = r.origen)) as unidades
    from reglas_descuento r
    join cliente_reglas cr on cr.regla_id = r.id and cr.cliente_id = p_cliente_id
    join grupos_descuento g on g.id = r.grupo_id and g.activo
    where r.activo
  ),
  sel as (
    select distinct on (t.gid, t.origen)
           t.gid, t.grupo, t.origen, t.unidades,
           t.cantidad_minima as siguiente, t.descuento_pct as dto_siguiente,
           (select coalesce(max(t2.descuento_pct), 0) from tiers t2
             where t2.gid = t.gid and t2.origen = t.origen and t2.cantidad_minima <= t.unidades) as dto_actual
    from tiers t
    where t.unidades > 0 and t.cantidad_minima > t.unidades
    order by t.gid, t.origen, t.cantidad_minima
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'grupo', grupo, 'origen', origen, 'unidades', unidades, 'siguiente', siguiente,
    'faltan', siguiente - unidades, 'dto_siguiente', dto_siguiente, 'dto_actual', dto_actual
  ) order by grupo), '[]'::jsonb)
  from sel;
$$;
