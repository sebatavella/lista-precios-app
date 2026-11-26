create or replace function calcular_pedido(p_cliente_id uuid, p_items jsonb)
returns jsonb
language plpgsql
as $$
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
  v_unidades_tipo numeric;
  v_dto_cant numeric;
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
    select p.id as producto_id, p.sku, p.nombre, p.tipo,
           p.precio_neto, p.iva_pct, (i->>'cantidad')::numeric as cantidad
    from jsonb_array_elements(p_items) i
    join productos p on p.id = (i->>'producto_id')::uuid
    where p.activo
  loop
    if v_item.precio_neto is null then
      raise exception 'Producto % no tiene precio (consultar). No se puede pedir online.', v_item.sku;
    end if;

    -- Unidades totales del MISMO TIPO en el pedido
    v_unidades_tipo := (
      select coalesce(sum((i->>'cantidad')::numeric),0)
      from jsonb_array_elements(p_items) i
      join productos p on p.id = (i->>'producto_id')::uuid
      where p.tipo = v_item.tipo and v_item.tipo is not null
    );

    -- La MAYOR regla aplicable por tipo (nunca se suman entre sí)
    select coalesce(max(descuento_pct),0) into v_dto_cant
    from reglas_descuento
    where tipo = v_item.tipo
      and activo
      and cantidad_minima <= coalesce(v_unidades_tipo, 0);

    v_items_calc := v_items_calc || jsonb_build_object(
      'producto_id', v_item.producto_id,
      'sku', v_item.sku,
      'nombre', v_item.nombre,
      'tipo', v_item.tipo,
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

  -- Descuento cliente (en cascada, sobre neto ya descontado por cantidad)
  v_dto_cliente_monto := round(v_subtotal_bruto * v_dto_cliente / 100, 2);
  v_subtotal_final := v_subtotal_bruto - v_dto_cliente_monto;

  -- IVA prorrateado
  select coalesce(sum(
    round(
      ((item->>'subtotal_neto_linea')::numeric * (1 - v_dto_cliente/100))
      * ((item->>'iva_pct_snapshot')::numeric / 100)
    , 2)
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
$$;