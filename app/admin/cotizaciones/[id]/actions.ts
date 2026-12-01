'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaff } from '@/lib/authz';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export async function convertirEnPedido(cotizacionId: string, itemsSeleccionados: string[]) {
  await requireStaff();
  const admin = createAdminClient();

  // 1. Traemos la cotización original y sus ítems
  const { data: cotizacion } = await admin
    .from('pedidos')
    .select('*, pedido_items(*)')
    .eq('id', cotizacionId)
    .single();

  if (!cotizacion) throw new Error('Cotización no encontrada');

  // 2. Filtramos los ítems seleccionados
  const itemsFiltrados = cotizacion.pedido_items.filter((i: any) => itemsSeleccionados.includes(i.id));
  if (itemsFiltrados.length === 0) throw new Error('No hay ítems seleccionados');

  // 3. Recalculamos los totales con los ítems seleccionados
  const r2 = (n: number) => Math.round(n * 100) / 100;
  let nuevoSubtotalBruto = 0;
  let nuevoIva = 0;
  itemsFiltrados.forEach((item: any) => {
    nuevoSubtotalBruto += item.subtotal_neto_linea;
  });
  nuevoSubtotalBruto = r2(nuevoSubtotalBruto);

  // El pedido no guarda el % de descuento del cliente, solo el monto: se deduce de la cotización
  const dtoClientePct = Number(cotizacion.subtotal_neto_bruto) > 0
    ? (Number(cotizacion.descuento_cliente_monto) / Number(cotizacion.subtotal_neto_bruto)) * 100
    : 0;

  // El descuento del cliente se aplica sobre el nuevo subtotal
  const nuevoDtoClienteMonto = r2(nuevoSubtotalBruto * (dtoClientePct / 100));
  const nuevoSubtotalFinal = r2(nuevoSubtotalBruto - nuevoDtoClienteMonto);

  // Recalculamos el IVA sobre la base ya descontada
  itemsFiltrados.forEach((item: any) => {
    const base = item.subtotal_neto_linea * (1 - dtoClientePct / 100);
    nuevoIva += r2(base * (item.iva_pct_snapshot / 100));
  });
  nuevoIva = r2(nuevoIva);

  const nuevoTotal = r2(nuevoSubtotalFinal + nuevoIva);

  // 4. Crear el nuevo pedido
  const { data: nuevoPedido, error: errPedido } = await admin
    .from('pedidos')
    .insert({
      cliente_id: cotizacion.cliente_id,
      vendedor_id: cotizacion.vendedor_id,
      moneda: cotizacion.moneda,
      estado: 'pendiente',
      tipo_documento: 'pedido',
      subtotal_neto_bruto: nuevoSubtotalBruto,
      descuento_cliente_monto: nuevoDtoClienteMonto,
      subtotal_neto_final: nuevoSubtotalFinal,
      iva_monto: nuevoIva,
      total: nuevoTotal,
      notas: cotizacion.notas,
      version_lista: cotizacion.version_lista,
      creado_por: cotizacion.creado_por
    })
    .select('id')
    .single();

  if (errPedido) throw new Error(errPedido.message);

  // 5. Copiar los ítems seleccionados al nuevo pedido
  const nuevosItems = itemsFiltrados.map((i: any) => ({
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

  await admin.from('pedido_items').insert(nuevosItems);

  // 6. La cotización original se conserva, marcada como cumplida
  await admin.from('pedidos').update({ estado: 'cumplido' }).eq('id', cotizacionId);

  revalidatePath('/admin/cotizaciones');
  revalidatePath('/admin/pedidos');
  redirect('/admin/pedidos');
}