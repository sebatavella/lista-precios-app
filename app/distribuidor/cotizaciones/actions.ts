'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireDistribuidorDelPedido, getActor, alcanceVendedor } from '@/lib/authz';
import { revalidatePath } from 'next/cache';
import { pctDescuento, totalesDeItems } from '@/lib/descuento';

export async function generarPedidoDesdeCotizacion(cotizacionId: string) {
  await requireDistribuidorDelPedido(cotizacionId);
  const admin = createAdminClient();

  // 1. Traemos la cotización y sus items
  const { data: cot } = await admin
    .from('pedidos')
    .select('*, pedido_items(*)')
    .eq('id', cotizacionId)
    .single();

  if (!cot) throw new Error('Cotización no encontrada');

  // 2. Creamos un nuevo pedido en firme
  const { data: nuevoPedido, error } = await admin.from('pedidos').insert({
    cliente_id: cot.cliente_id,
    vendedor_id: cot.vendedor_id,
    moneda: cot.moneda,
    estado: 'pendiente',
    tipo_documento: 'pedido',
    subtotal_neto_bruto: cot.subtotal_neto_bruto,
    descuento_cliente_monto: cot.descuento_cliente_monto,
    subtotal_neto_final: cot.subtotal_neto_final,
    iva_monto: cot.iva_monto,
    total: cot.total,
    notas: `Generado desde cotización #${cot.numero}`,
    version_lista: cot.version_lista,
    creado_por: cot.creado_por,
    es_eventual: cot.es_eventual,
    cliente_eventual_nombre: cot.cliente_eventual_nombre,
    cliente_eventual_contacto: cot.cliente_eventual_contacto,
    descuento_eventual_pct: cot.descuento_eventual_pct,
    eventual_distribuidor_id: cot.eventual_distribuidor_id,
  }).select('id').single();

  if (error) throw new Error(error.message);

  // 3. Copiamos los items a ese pedido
  const items = cot.pedido_items.map((i: any) => ({
    pedido_id: nuevoPedido.id,
    producto_id: i.producto_id,
    sku_snapshot: i.sku_snapshot,
    nombre_snapshot: i.nombre_snapshot,
    cantidad: i.cantidad,
    precio_neto_snapshot: i.precio_neto_snapshot,
    iva_pct_snapshot: i.iva_pct_snapshot,
    descuento_cantidad_pct: i.descuento_cantidad_pct,
    precio_neto_con_dto_cant: i.precio_neto_con_dto_cant,
    subtotal_neto_linea: i.subtotal_neto_linea
  }));

  await admin.from('pedido_items').insert(items);

  // 4. Marcamos la cotización original como 'cumplido'
  await admin.from('pedidos').update({ estado: 'cumplido' }).eq('id', cotizacionId);

  // 5. Refrescamos la vista
  revalidatePath('/distribuidor/cotizaciones');
  return nuevoPedido.id as string;
}

export async function marcarCumplido(cotizacionId: string) {
  await requireDistribuidorDelPedido(cotizacionId);
  const admin = createAdminClient();
  await admin.from('pedidos').update({ estado: 'cumplido' }).eq('id', cotizacionId);
  revalidatePath('/distribuidor/cotizaciones');
}

// Un cliente eventual no tiene usuario para confirmar: lo confirma quien cotizó
// después de hablar con el cliente.
export async function confirmarCotizacionEventual(cotizacionId: string) {
  await requireDistribuidorDelPedido(cotizacionId);
  const admin = createAdminClient();
  const { data: cot } = await admin
    .from('pedidos').select('es_eventual, estado, fecha_vencimiento').eq('id', cotizacionId).single();
  if (!cot?.es_eventual) throw new Error('Esta cotización no es de un cliente eventual');
  if (cot.estado !== 'borrador') throw new Error('Solo se puede confirmar una cotización en borrador');
  if (cot.fecha_vencimiento && new Date(cot.fecha_vencimiento) < new Date()) {
    await admin.from('pedidos').update({ estado: 'caducado' }).eq('id', cotizacionId);
    throw new Error('Esta cotización ha caducado.');
  }
  await admin.from('pedidos').update({ estado: 'confirmada' }).eq('id', cotizacionId);
  revalidatePath('/distribuidor/cotizaciones');
  revalidatePath(`/distribuidor/cotizaciones/${cotizacionId}`);
}


// Genera el pedido solo con algunos ítems de una cotización confirmada.
// Si se eligen todos, la cotización queda cumplida; si no, conserva los ítems restantes (con totales recalculados).
export async function generarPedidoParcial(cotizacionId: string, itemIds: string[]) {
  await requireDistribuidorDelPedido(cotizacionId);
  const admin = createAdminClient();

  const { data: cot } = await admin.from('pedidos').select('*, pedido_items(*)').eq('id', cotizacionId).single();
  if (!cot) throw new Error('Cotización no encontrada');
  if (cot.tipo_documento !== 'cotizacion' || cot.estado !== 'confirmada')
    throw new Error('La cotización tiene que estar confirmada para generar el pedido.');

  const todos: any[] = cot.pedido_items ?? [];
  const elegidos = todos.filter(i => itemIds.includes(i.id));
  if (elegidos.length === 0) throw new Error('No hay ítems seleccionados');
  const resto = todos.filter(i => !itemIds.includes(i.id));
  const completo = resto.length === 0;

  const dtoPct = pctDescuento(cot.descuento_cliente_monto, cot.subtotal_neto_bruto);
  const tot = completo
    ? { subtotal_neto_bruto: cot.subtotal_neto_bruto, descuento_cliente_monto: cot.descuento_cliente_monto, subtotal_neto_final: cot.subtotal_neto_final, iva_monto: cot.iva_monto, total: cot.total }
    : totalesDeItems(elegidos, dtoPct);

  const { data: nuevo, error } = await admin.from('pedidos').insert({
    cliente_id: cot.cliente_id,
    vendedor_id: cot.vendedor_id,
    moneda: cot.moneda,
    estado: 'pendiente',
    tipo_documento: 'pedido',
    ...tot,
    notas: `Generado desde cotización #${cot.numero}${completo ? '' : ' (parcial)'}`,
    version_lista: cot.version_lista,
    creado_por: cot.creado_por,
    es_eventual: cot.es_eventual,
    cliente_eventual_nombre: cot.cliente_eventual_nombre,
    cliente_eventual_contacto: cot.cliente_eventual_contacto,
    descuento_eventual_pct: cot.descuento_eventual_pct,
    eventual_distribuidor_id: cot.eventual_distribuidor_id,
  }).select('id').single();
  if (error || !nuevo) throw new Error(error?.message ?? 'No se pudo crear el pedido');

  const { error: errItems } = await admin.from('pedido_items').insert(elegidos.map(i => ({
    pedido_id: nuevo.id,
    producto_id: i.producto_id,
    sku_snapshot: i.sku_snapshot,
    nombre_snapshot: i.nombre_snapshot,
    cantidad: i.cantidad,
    precio_neto_snapshot: i.precio_neto_snapshot,
    iva_pct_snapshot: i.iva_pct_snapshot,
    descuento_cantidad_pct: i.descuento_cantidad_pct,
    precio_neto_con_dto_cant: i.precio_neto_con_dto_cant,
    subtotal_neto_linea: i.subtotal_neto_linea,
  })));
  if (errItems) {
    await admin.from('pedidos').delete().eq('id', nuevo.id);
    throw new Error(errItems.message);
  }

  if (completo) {
    await admin.from('pedidos').update({ estado: 'cumplido' }).eq('id', cotizacionId);
  } else {
    // La cotización conserva solo lo que todavía no se pidió
    await admin.from('pedido_items').delete().in('id', elegidos.map(i => i.id));
    await admin.from('pedidos').update(totalesDeItems(resto, dtoPct)).eq('id', cotizacionId);
  }

  revalidatePath('/distribuidor/cotizaciones');
  revalidatePath(`/distribuidor/cotizaciones/${cotizacionId}`);
  return nuevo.id as string;
}

// Deja constancia en el pedido del cliente de que ya se envió a Hydrom (evita enviarlo dos veces)
export async function marcarEnviadoAHydrom(pedidoId: string, numeroHydrom: number) {
  await requireDistribuidorDelPedido(pedidoId);
  const actor = await getActor();
  if (!actor) throw new Error('Sin permiso');
  if (actor.rol !== 'distribuidor') {
    const alc = await alcanceVendedor(actor);
    if (!alc?.adminEmpresa) throw new Error('Sin permiso');
  }
  const admin = createAdminClient();
  const { data: p } = await admin.from('pedidos').select('notas').eq('id', pedidoId).single();
  const marca = `Enviado a Hydrom (pedido #${numeroHydrom})`;
  await admin.from('pedidos').update({ notas: [p?.notas, marca].filter(Boolean).join(' · ') }).eq('id', pedidoId);
  revalidatePath(`/distribuidor/cotizaciones/${pedidoId}`);
}
