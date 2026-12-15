'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esCargadorDePedidos } from '@/lib/authz';
import { enviarMail, esc, APP_URL } from '@/lib/mail';
import { revalidatePath } from 'next/cache';

// El backoffice (o un admin/supervisor) marca que cargó el pedido en el sistema y anota su número.
export async function marcarCargado(pedidoId: string, numeroSistema: string) {
  const actor = await getActor();
  if (!actor || !(await esCargadorDePedidos(actor))) throw new Error('Sin permiso');
  const numero = String(numeroSistema ?? '').trim().slice(0, 40);
  if (!numero) throw new Error('Anotá el número con el que quedó cargado en el sistema.');

  const admin = createAdminClient();
  const { data: ped } = await admin.from('pedidos')
    .select('id, numero, estado, creado_por, cliente_eventual_nombre, es_eventual, clientes(email, profiles(nombre))')
    .eq('id', pedidoId).maybeSingle();
  if (!ped) throw new Error('Pedido no encontrado');
  if (ped.estado !== 'confirmado_vendedor') throw new Error('Este pedido no está pendiente de carga.');

  const { error } = await admin.from('pedidos').update({
    estado: 'cargado',
    cargado_por: actor.user.id,
    cargado_at: new Date().toISOString(),
    numero_sistema: numero,
  }).eq('id', pedidoId);
  if (error) throw new Error(error.message);

  // Avisa al vendedor que lo confirmó
  try {
    if (ped.creado_por && ped.creado_por !== actor.user.id) {
      const { data: v } = await admin.from('clientes').select('email').eq('id', ped.creado_por).maybeSingle();
      if (v?.email) await enviarMail({
        to: v.email,
        subject: `Tu pedido #${ped.numero} ya está cargado`,
        html: `<p>El pedido #${ped.numero} quedó cargado en el sistema con el número <b>${esc(numero)}</b>.</p><p><a href="${APP_URL}/distribuidor/cotizaciones">Ver mis pedidos</a></p>`,
      });
    }
  } catch (e) { console.error('No se pudo avisar la carga del pedido', pedidoId, e); }

  revalidatePath('/distribuidor/cargar');
  revalidatePath('/admin/pedidos');
  revalidatePath(`/admin/pedidos/${pedidoId}`);
}
