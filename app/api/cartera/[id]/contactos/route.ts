import { NextResponse } from 'next/server';
import { getActor } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { cuentaVisible } from '@/lib/cartera';

// Contactos de una ficha de la cartera. GET: los activos. POST: alta, edición o baja ({ id?, nombre, cargo, telefono, email, notas, activo? }).
// Los cargan el staff y el vendedor de esa cartera.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!(await cuentaVisible(actor, id))) return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });
  const admin = createAdminClient();
  const { data, error } = await admin.from('cuenta_contactos').select('id, nombre, cargo, telefono, email, notas')
    .eq('cuenta_id', id).eq('activo', true).order('nombre');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ contactos: data ?? [] });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!(await cuentaVisible(actor, id))) return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });
  const b = await req.json();
  const t = (v: any, n: number) => String(v ?? '').trim().slice(0, n) || null;
  const admin = createAdminClient();

  if (b.id && b.activo === false) {
    const { error } = await admin.from('cuenta_contactos').update({ activo: false }).eq('id', b.id).eq('cuenta_id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  const fila = { nombre: t(b.nombre, 120), cargo: t(b.cargo, 80), telefono: t(b.telefono, 60), email: t(b.email, 160), notas: t(b.notas, 1000) };
  if (!fila.nombre) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
  const { data, error } = b.id
    ? await admin.from('cuenta_contactos').update(fila).eq('id', b.id).eq('cuenta_id', id).select('id').single()
    : await admin.from('cuenta_contactos').insert({ ...fila, cuenta_id: id, creado_por: actor.user.id }).select('id').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
