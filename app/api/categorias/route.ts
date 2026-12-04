import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';

export async function POST(req: Request) {
  const supabase = await createClient();
  const actor = await getActor();
  if (!actor) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }
  if (!esStaff(actor)) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const body = await req.json();
  const { error } = await supabase.from('categorias').insert({
    nombre: body.nombre,
    parent_id: body.parent_id || null,
    orden: 0
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
// Borrar una categoría. Si tiene productos, hace falta confirmar (force) y quedan sin categoría.
export async function DELETE(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const { id, force } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: 'Falta la categoría' }, { status: 400 });

  const admin = createAdminClient();
  const { count: hijas } = await admin.from('categorias').select('id', { count: 'exact', head: true }).eq('parent_id', id);
  if (hijas) return NextResponse.json({ error: `Tiene ${hijas} subcategoría(s). Borrá o movelas primero.` }, { status: 409 });

  const { data: reglas } = await admin.from('reglas_descuento').select('nombre').eq('categoria_raiz_id', id);
  if (reglas?.length) return NextResponse.json({
    error: `Esta categoría la usa una regla de descuento (${reglas.map((r: any) => r.nombre).join(', ')}). Cambiá la categoría de esa regla en Admin → Reglas de descuento y después borrala.`,
  }, { status: 409 });

  const { data: enGrupos } = await admin.from('grupo_categorias').select('grupos_descuento(nombre)').eq('categoria_id', id);
  if (enGrupos?.length) return NextResponse.json({
    error: `Esta categoría está en un grupo de descuento (${enGrupos.map((g: any) => g.grupos_descuento?.nombre).filter(Boolean).join(', ')}). Sacala del grupo en Admin → Reglas de descuento y después borrala.`,
  }, { status: 409 });

  const { count: productos } = await admin.from('productos').select('id', { count: 'exact', head: true }).eq('categoria_id', id);
  if (productos && !force) return NextResponse.json({ confirmar: true, productos }, { status: 409 });
  if (productos) {
    const { error } = await admin.from('productos').update({ categoria_id: null }).eq('categoria_id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const { error } = await admin.from('categorias').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
