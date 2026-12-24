import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { cuentaVisible } from '@/lib/cartera';
import { MOTIVOS_PERDIDA } from '@/lib/gestiones';

// Marca una cotización de un cliente de la cartera como ganada o perdida (con motivo) y cierra su seguimiento.
// body: { id, resultado: 'ganada' | 'perdida' | null, motivo?, detalle? }
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const b = await req.json();
  const admin = createAdminClient();
  const { data: cot } = await admin.from('pedidos').select('id, numero, tipo_documento, cuenta_id').eq('id', b.id).maybeSingle();
  if (!cot || cot.tipo_documento !== 'cotizacion') return NextResponse.json({ error: 'Cotización no encontrada' }, { status: 404 });
  if (!esStaff(actor) && !(cot.cuenta_id && await cuentaVisible(actor, cot.cuenta_id)))
    return NextResponse.json({ error: 'Cotización no encontrada' }, { status: 404 });

  const resultado = b.resultado === 'ganada' || b.resultado === 'perdida' ? b.resultado : null;
  let motivo: string | null = null;
  if (resultado === 'perdida') {
    if (!(MOTIVOS_PERDIDA as readonly string[]).includes(b.motivo)) return NextResponse.json({ error: 'Elegí el motivo' }, { status: 400 });
    const det = String(b.detalle ?? '').trim().slice(0, 500);
    motivo = det ? `${b.motivo}: ${det}` : b.motivo;
  } else if (resultado === 'ganada') {
    motivo = String(b.detalle ?? '').trim().slice(0, 500) || null;
  }
  const { error } = await admin.from('pedidos').update({
    resultado, motivo_resultado: motivo,
    resultado_at: resultado ? new Date().toISOString() : null, resultado_por: resultado ? actor.user.id : null,
  }).eq('id', cot.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (resultado) {
    await admin.from('acciones').update({
      estado: 'cerrada', cerrada_at: new Date().toISOString(), cerrada_por: actor.user.id,
      nota_cierre: resultado === 'ganada' ? 'Cotización ganada' : `Cotización perdida: ${motivo}`,
    }).eq('origen', 'cotizacion').eq('origen_id', cot.id).eq('estado', 'pendiente');
  }
  return NextResponse.json({ ok: true });
}
