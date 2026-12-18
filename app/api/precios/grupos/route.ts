import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso de administrador' }, { status: 403 });
  const admin = createAdminClient();
  const b = await req.json().catch(() => ({}));
  const nombre = String(b.nombre ?? '').trim().slice(0, 80);

  if (b.accion === 'crear') {
    if (!nombre) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
    const { error } = await admin.from('grupos_aumento').insert({ nombre });
    if (error) return NextResponse.json({ error: error.code === '23505' ? 'Ya existe un grupo con ese nombre' : error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (b.accion === 'renombrar') {
    if (!nombre) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
    const { error } = await admin.from('grupos_aumento').update({ nombre }).eq('id', b.id);
    if (error) return NextResponse.json({ error: error.code === '23505' ? 'Ya existe un grupo con ese nombre' : error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (b.accion === 'eliminar') {
    const { count } = await admin.from('aumentos').select('id', { count: 'exact', head: true }).eq('grupo_id', b.id);
    if ((count ?? 0) > 0) return NextResponse.json({ error: 'Ese grupo ya tiene aumentos aplicados y no se puede eliminar' }, { status: 400 });
    const { error } = await admin.from('grupos_aumento').delete().eq('id', b.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  // Asignar el grupo de una categoría (pesos o dólares). grupo_id vacío = hereda de la categoría madre
  if (b.accion === 'categoria') {
    const grupo = b.grupo_id ? String(b.grupo_id) : null;
    const col = b.usd ? 'grupo_aumento_usd_id' : 'grupo_aumento_id';
    const { error } = await admin.from('categorias').update({ [col]: grupo }).eq('id', b.categoria_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
}
