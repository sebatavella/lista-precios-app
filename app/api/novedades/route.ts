import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';

export const runtime = 'nodejs';

// Alta / edición / baja de novedades y del WhatsApp de contacto. Solo admin y supervisor.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  let b: any;
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 }); }
  const admin = createAdminClient();

  if (b.accion === 'whatsapp') {
    const num = String(b.numero ?? '').replace(/\D/g, '');
    if (num.length < 8 || num.length > 15) return NextResponse.json({ error: 'Número inválido (con código de país, ej: 5493511234567)' }, { status: 400 });
    const { data: ex } = await admin.from('config').select('key').eq('key', 'whatsapp_contacto').maybeSingle();
    const { error } = ex
      ? await admin.from('config').update({ value: num }).eq('key', 'whatsapp_contacto')
      : await admin.from('config').insert({ key: 'whatsapp_contacto', value: num });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (b.accion === 'crear') {
    const titulo = String(b.titulo ?? '').trim().slice(0, 120);
    const texto = String(b.texto ?? '').trim().slice(0, 500);
    const tipo = b.tipo === 'oferta' ? 'oferta' : 'novedad';
    if (!titulo) return NextResponse.json({ error: 'Falta el título' }, { status: 400 });
    const { data, error } = await admin.from('novedades').insert({ titulo, texto: texto || null, tipo }).select('*').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, novedad: data });
  }

  const id = String(b.id ?? '');
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

  if (b.accion === 'activo') {
    const { error } = await admin.from('novedades').update({ activo: b.activo === true }).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  if (b.accion === 'borrar') {
    const { error } = await admin.from('novedades').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
}
