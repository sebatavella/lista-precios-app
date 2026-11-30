'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireDistribuidorDelPedido } from '@/lib/authz';
import { revalidatePath } from 'next/cache';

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
    version_lista: cot.version_lista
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
}

export async function marcarCumplido(cotizacionId: string) {
  await requireDistribuidorDelPedido(cotizacionId);
  const admin = createAdminClient();
  await admin.from('pedidos').update({ estado: 'cumplido' }).eq('id', cotizacionId);
  revalidatePath('/distribuidor/cotizaciones');
}