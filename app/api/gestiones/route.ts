import { NextResponse } from 'next/server';
import { getActor } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { cuentaVisible, vendedorDelActor } from '@/lib/cartera';
import { TIPOS_GESTION } from '@/lib/gestiones';
import { hoyArgentina } from '@/lib/suplencias';

const reFecha = /^\d{4}-\d{2}-\d{2}$/;

// Registra una gestión con un cliente de la cartera (visita, llamada, WhatsApp, mail).
// Si trae próxima acción, crea el seguimiento para esa fecha.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const b = await req.json();

  const cuenta = await cuentaVisible(actor, b.cuenta_id);
  if (!cuenta) return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });
  const vendedorId = (await vendedorDelActor(actor)) ?? cuenta.vendedor_id;

  const tipo = String(b.tipo ?? '');
  if (!TIPOS_GESTION.some(t => t.id === tipo)) return NextResponse.json({ error: 'Tipo de gestión inválido' }, { status: 400 });
  const hoy = hoyArgentina();
  const fecha = reFecha.test(String(b.fecha ?? '')) ? String(b.fecha) : hoy;
  if (fecha > hoy) return NextResponse.json({ error: 'La fecha de la gestión no puede ser futura' }, { status: 400 });
  const hora = /^\d{2}:\d{2}$/.test(String(b.hora ?? '')) ? String(b.hora) : null;
  const proxima = reFecha.test(String(b.proxima_accion ?? '')) ? String(b.proxima_accion) : null;
  if (proxima && proxima < fecha) return NextResponse.json({ error: 'La próxima acción no puede ser anterior a la gestión' }, { status: 400 });
  const texto = (v: any, n: number) => String(v ?? '').trim().slice(0, n) || null;

  const visito = tipo === 'visita' && b.visito !== false;
  const fila = {
    cuenta_id: cuenta.id, vendedor_id: vendedorId, fecha, hora, tipo, visito,
    contacto_efectivo: b.contacto_efectivo === true,
    resultado: texto(b.resultado, 120),
    pidio_cotizacion: b.pidio_cotizacion === true,
    pedido_directo: b.pedido_directo === true,
    observaciones: texto(b.observaciones, 4000),
    proxima_accion: proxima,
    creado_por: actor.user.id,
    contacto_id: null as string | null,
  };
  const admin = createAdminClient();
  if (b.contacto_id) {
    const { data: ct } = await admin.from('cuenta_contactos').select('id').eq('id', b.contacto_id).eq('cuenta_id', cuenta.id).maybeSingle();
    fila.contacto_id = ct?.id ?? null;
  }
  const { data: v, error } = await admin.from('visitas').insert(fila).select('id').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (proxima) {
    const titulo = texto(b.proxima_titulo, 160) || (fila.pidio_cotizacion ? 'Enviar cotización' : `Seguimiento: ${fila.resultado ?? 'volver a contactar'}`);
    const { error: e2 } = await admin.from('acciones').insert({
      cuenta_id: cuenta.id, vendedor_id: vendedorId, origen: 'visita', origen_id: v.id,
      tipo: fila.pidio_cotizacion ? 'Generar cotización' : 'Seguimiento', titulo,
      detalle: fila.observaciones, fecha_objetivo: proxima, prioridad: fila.pidio_cotizacion ? 'alta' : 'media',
      creado_por: actor.user.id,
    });
    if (e2) return NextResponse.json({ error: 'La gestión se guardó, pero no el seguimiento: ' + e2.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id: v.id });
}
