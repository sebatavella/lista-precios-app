'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAccesoPedido } from '@/lib/authz';
import { revalidatePath } from 'next/cache';
import { enviarMail, esc, APP_URL } from '@/lib/mail';

// Avisa por mail al distribuidor cuando su cliente confirma una cotización
async function notificarDistribuidor(cotizacionId: string, mensaje: string) {
  try {
    const admin = createAdminClient();
    const { data: cot } = await admin.from('pedidos').select('clientes(distribuidor_id)').eq('id', cotizacionId).single();
    const cli: any = Array.isArray((cot as any)?.clientes) ? (cot as any).clientes[0] : (cot as any)?.clientes;
    if (!cli?.distribuidor_id) return;
    const { data: dist } = await admin.from('clientes').select('email').eq('id', cli.distribuidor_id).maybeSingle();
    if (!dist?.email) return;
    await enviarMail({
      to: dist.email,
      subject: 'Tu cliente confirmó una cotización',
      html: `<p>${esc(mensaje)}</p><p><a href="${APP_URL}/distribuidor/cotizaciones">Ver cotizaciones</a></p>`,
    });
  } catch (e) {
    console.error('No se pudo avisar al distribuidor', e);
  }
}

// Supabase devuelve la relación como objeto o como lista según el caso
function nombreDe(cli: any): string | undefined {
  const c = Array.isArray(cli) ? cli[0] : cli;
  const p = Array.isArray(c?.profiles) ? c.profiles[0] : c?.profiles;
  return p?.nombre;
}

export async function confirmarCotizacion(cotizacionId: string) {
  await requireAccesoPedido(cotizacionId);
  const admin = createAdminClient();
  
  // 1. Traemos la cotización para verificar
  const { data: cotizacion } = await admin
    .from('pedidos')
    .select('fecha_vencimiento, estado, tipo_documento, numero, clientes(profiles(nombre))')
    .eq('id', cotizacionId)
    .single();

  if (!cotizacion) throw new Error('Cotización no encontrada');

  if (cotizacion.estado === 'caducado') {
    throw new Error('Esta cotización ha caducado y no puede confirmarse.');
  }
  if (cotizacion.estado !== 'borrador') throw new Error('Esta cotización ya fue confirmada o cerrada.');

  if (cotizacion.fecha_vencimiento && new Date(cotizacion.fecha_vencimiento) < new Date()) {
    await admin.from('pedidos').update({ estado: 'caducado' }).eq('id', cotizacionId);
    throw new Error('Esta cotización ha caducado y no puede confirmarse.');
  }

  // 2. CAMBIAMOS EL ESTADO A 'confirmada' (NO cambiamos tipo_documento)
  await admin.from('pedidos').update({ 
    estado: 'confirmada' 
  }).eq('id', cotizacionId);

  // 3. Notificar al distribuidor
  const mensaje = `Hola, tu cliente ${nombreDe(cotizacion.clientes) || 'el cliente'} confirmó la cotización #${cotizacion.numero}. Ingresá al panel para generar el pedido.`;
  await notificarDistribuidor(cotizacionId, mensaje);
  
  revalidatePath('/cliente/mis-pedidos');
  revalidatePath('/distribuidor/cotizaciones');
}

export async function confirmarCotizacionParcial(cotizacionId: string, itemsSeleccionados: string[]) {
  await requireAccesoPedido(cotizacionId);
  const admin = createAdminClient();

  // 1. Traemos la cotización y sus items
  const { data: cotizacion } = await admin
    .from('pedidos')
    .select('*, pedido_items(*), clientes(distribuidor_id, profiles(nombre))')
    .eq('id', cotizacionId)
    .single();

  if (!cotizacion) throw new Error('Cotización no encontrada');
  if (cotizacion.estado === 'caducado') throw new Error('Esta cotización ha caducado.');
  if (cotizacion.estado !== 'borrador') throw new Error('Esta cotización ya fue confirmada o cerrada.');

  // 2. Filtramos los items seleccionados
  const itemsFiltrados = cotizacion.pedido_items.filter((i: any) => itemsSeleccionados.includes(i.id));
  if (itemsFiltrados.length === 0) throw new Error('No hay ítems seleccionados');

  // 3. Recalculamos totales, manteniendo el descuento del cliente de la cotización
  const r2 = (n: number) => Math.round(n * 100) / 100;
  let nuevoSubtotal = 0;
  itemsFiltrados.forEach((i: any) => nuevoSubtotal += i.subtotal_neto_linea);
  nuevoSubtotal = r2(nuevoSubtotal);

  // Solo se guarda el monto del descuento: se deduce el porcentaje de la cotización original
  const dtoPct = Number(cotizacion.subtotal_neto_bruto) > 0
    ? (Number(cotizacion.descuento_cliente_monto) / Number(cotizacion.subtotal_neto_bruto)) * 100
    : 0;
  const nuevoDtoMonto = r2(nuevoSubtotal * (dtoPct / 100));
  const nuevoSubtotalFinal = r2(nuevoSubtotal - nuevoDtoMonto);

  let nuevoIva = 0;
  itemsFiltrados.forEach((i: any) => {
    nuevoIva += r2(i.subtotal_neto_linea * (1 - dtoPct / 100) * (i.iva_pct_snapshot / 100));
  });
  nuevoIva = r2(nuevoIva);

  const nuevoTotal = r2(nuevoSubtotalFinal + nuevoIva);

  // 4. Actualizar pedido (estado confirmada, NO tipo_documento)
  await admin.from('pedidos').update({ 
    estado: 'confirmada',
    subtotal_neto_bruto: nuevoSubtotal,
    descuento_cliente_monto: nuevoDtoMonto,
    subtotal_neto_final: nuevoSubtotalFinal,
    iva_monto: nuevoIva,
    total: nuevoTotal
  }).eq('id', cotizacionId);

  // 5. Borrar items no seleccionados
  const idsAEliminar = cotizacion.pedido_items
    .filter((i: any) => !itemsSeleccionados.includes(i.id))
    .map((i: any) => i.id);
  
  if (idsAEliminar.length > 0) {
    await admin.from('pedido_items').delete().in('id', idsAEliminar);
  }

  // 6. Notificar al distribuidor
  const mensaje = `Hola, tu cliente ${nombreDe(cotizacion.clientes) || 'el cliente'} confirmó parcialmente la cotización #${cotizacion.numero}. Ingresá al panel para generar el pedido.`;
  await notificarDistribuidor(cotizacionId, mensaje);

  revalidatePath('/cliente/mis-pedidos');
  revalidatePath('/distribuidor/cotizaciones');
}