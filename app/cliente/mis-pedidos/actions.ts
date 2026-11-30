'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAccesoPedido } from '@/lib/authz';
import { revalidatePath } from 'next/cache';

// Función auxiliar para notificar al distribuidor
async function notificarDistribuidor(cotizacionId: string, mensaje: string) {
  const admin = createAdminClient();
  
  const { data: cotizacion } = await admin
    .from('pedidos')
    .select('*, clientes(distribuidor_id, profiles(nombre))')
    .eq('id', cotizacionId)
    .single();

  if (!cotizacion?.clientes?.[0]?.distribuidor_id) return;

  const { data: dist } = await admin
    .from('clientes')
    .select('telefono, profiles(nombre)')
    .eq('id', cotizacion.clientes[0].distribuidor_id)
    .single();

  if (dist?.telefono) {
    const link = `https://wa.me/${dist.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(mensaje)}`;
    console.log('Notificación para distribuidor:', link);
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

  // 2. Filtramos los items seleccionados
  const itemsFiltrados = cotizacion.pedido_items.filter((i: any) => itemsSeleccionados.includes(i.id));
  if (itemsFiltrados.length === 0) throw new Error('No hay ítems seleccionados');

  // 3. Recalculamos totales
  let nuevoSubtotal = 0;
  itemsFiltrados.forEach((i: any) => nuevoSubtotal += i.subtotal_neto_linea);
  
  let nuevoIva = 0;
  itemsFiltrados.forEach((i: any) => {
    nuevoIva += i.subtotal_neto_linea * (i.iva_pct_snapshot / 100);
  });

  const nuevoTotal = nuevoSubtotal + nuevoIva;

  // 4. Actualizar pedido (estado confirmada, NO tipo_documento)
  await admin.from('pedidos').update({ 
    estado: 'confirmada',
    subtotal_neto_bruto: nuevoSubtotal,
    subtotal_neto_final: nuevoSubtotal,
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