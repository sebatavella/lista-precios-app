import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { hoyArgentina } from '@/lib/suplencias';

// Designa (o quita) el suplente por licencia de un vendedor de Hydrom. Admin y supervisor.
// body: { vendedor_id, suplente_id | null, desde?: 'YYYY-MM-DD', hasta: 'YYYY-MM-DD' }
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const { vendedor_id, suplente_id, desde, hasta } = await req.json();
  const admin = createAdminClient();

  const { data: v } = await admin.from('vendedores').select('id, nombre, distribuidor_id')
    .eq('id', vendedor_id).is('distribuidor_id', null).maybeSingle();
  if (!v) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });

  // Quitar la suplencia
  if (!suplente_id) {
    await admin.from('vendedores').update({ suplente_id: null, suplente_desde: null, suplente_hasta: null }).eq('id', v.id);
    return NextResponse.json({ ok: true });
  }

  if (suplente_id === v.id) return NextResponse.json({ error: 'El suplente no puede ser la misma persona' }, { status: 400 });
  const { data: s } = await admin.from('vendedores').select('id, nombre, activo')
    .eq('id', suplente_id).is('distribuidor_id', null).maybeSingle();
  if (!s || !s.activo) return NextResponse.json({ error: 'El suplente no existe o está dado de baja' }, { status: 400 });

  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof hasta !== 'string' || !re.test(hasta)) return NextResponse.json({ error: 'Indicá hasta qué fecha dura la licencia' }, { status: 400 });
  if (desde && (typeof desde !== 'string' || !re.test(desde))) return NextResponse.json({ error: 'Fecha "desde" inválida' }, { status: 400 });
  if (hasta < hoyArgentina()) return NextResponse.json({ error: 'La fecha "hasta" ya pasó' }, { status: 400 });
  if (desde && hasta < desde) return NextResponse.json({ error: 'La fecha "hasta" es anterior a "desde"' }, { status: 400 });

  const { error } = await admin.from('vendedores')
    .update({ suplente_id: s.id, suplente_desde: desde || null, suplente_hasta: hasta }).eq('id', v.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
