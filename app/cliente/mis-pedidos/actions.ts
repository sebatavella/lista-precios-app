'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAccesoPedido } from '@/lib/authz';
import { revalidatePath } from 'next/cache';
import { enviarMail, esc, APP_URL } from '@/lib/mail';
import { pctDescuento, totalesDeItems } from '@/lib/descuento';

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

  // 3. Totales de lo confirmado, manteniendo el descuento (en %) de la cotización original
  const dtoPct = pctDescuento(cotizacion.descuento_cliente_monto, cotizacion.subtotal_neto_bruto);
  const resto = cotizacion.pedido_items.filter((i: any) => !itemsSeleccionados.includes(i.id));

  // 4. Lo que no se eligió NO se pierde: queda en una cotización nueva, con el mismo vencimiento
  let restoId: string | null = null;
  if (resto.length > 0) {
    const { data: nueva, error: errNueva } = await admin.from('pedidos').insert({
      cliente_id: cotizacion.cliente_id,
      vendedor_id: cotizacion.vendedor_id,
      moneda: cotizacion.moneda,
      estado: 'borrador',
      tipo_documento: 'cotizacion',
      ...totalesDeItems(resto, dtoPct),
      notas: `Ítems restantes de la cotización #${cotizacion.numero}`,
      version_lista: cotizacion.version_lista,
      creado_por: cotizacion.creado_por,
      fecha_vencimiento: cotizacion.fecha_vencimiento,
      es_eventual: cotizacion.es_eventual,
      cliente_eventual_nombre: cotizacion.cliente_eventual_nombre,
      cliente_eventual_contacto: cotizacion.cliente_eventual_contacto,
      descuento_eventual_pct: cotizacion.descuento_eventual_pct,
      eventual_distribuidor_id: cotizacion.eventual_distribuidor_id,
    }).select('id').single();
    if (errNueva || !nueva) throw new Error(errNueva?.message ?? 'No se pudo guardar el resto de la cotización');
    const { error: errItems } = await admin.from('pedido_items').insert(resto.map((i: any) => ({
      pedido_id: nueva.id,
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
      await admin.from('pedidos').delete().eq('id', nueva.id);
      throw new Error(errItems.message);
    }
    restoId = nueva.id;
  }

  // 5. La cotización original queda confirmada solo con lo elegido
  await admin.from('pedidos').update({ estado: 'confirmada', ...totalesDeItems(itemsFiltrados, dtoPct) }).eq('id', cotizacionId);
  if (resto.length > 0) {
    await admin.from('pedido_items').delete().in('id', resto.map((i: any) => i.id));
  }

  // 6. Notificar al distribuidor
  const mensaje = `Hola, tu cliente ${nombreDe(cotizacion.clientes) || 'el cliente'} confirmó parcialmente la cotización #${cotizacion.numero}. Ingresá al panel para generar el pedido.`;
  await notificarDistribuidor(cotizacionId, mensaje);

  revalidatePath('/cliente/mis-pedidos');
  revalidatePath('/distribuidor/cotizaciones');
}