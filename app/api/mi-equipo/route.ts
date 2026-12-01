import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor } from '@/lib/authz';

export const runtime = 'nodejs';

// Activar / desactivar a un miembro del equipo de la propia empresa.
// Solo el administrador de la empresa cliente, y solo sobre usuarios de su misma empresa.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !actor.activo) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const admin = createAdminClient();
  const { data: yo } = await admin.from('clientes')
    .select('empresa_id, es_admin_cliente').eq('id', actor.user.id).maybeSingle();
  if (!yo?.es_admin_cliente) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 }); }
  const id = String(body?.id ?? '');
  const activo = body?.activo === true;
  if (!id || id === actor.user.id) return NextResponse.json({ error: 'Operación inválida' }, { status: 400 });

  const { data: objetivo } = await admin.from('clientes')
    .select('id, empresa_id, es_admin_cliente').eq('id', id).maybeSingle();
  if (!objetivo || objetivo.empresa_id !== yo.empresa_id || objetivo.es_admin_cliente)
    return NextResponse.json({ error: 'No pertenece a tu equipo' }, { status: 403 });

  const { error } = await admin.from('clientes').update({ activo }).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
