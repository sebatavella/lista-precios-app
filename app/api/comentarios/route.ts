import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

const TIPOS = ['bug', 'mejora', 'otro'];
const ESTADOS = ['nuevo', 'en_curso', 'resuelto', 'descartado'];
const MAX_POR_DIA = 20;

// Cualquier usuario con sesión deja un comentario (error, mejora u otro).
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  let body: any;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  const mensaje = String(body?.mensaje ?? '').trim();
  const tipo = TIPOS.includes(body?.tipo) ? body.tipo : 'otro';
  if (mensaje.length < 3) return NextResponse.json({ error: 'Escribí un comentario' }, { status: 400 });
  if (mensaje.length > 4000) return NextResponse.json({ error: 'El comentario es demasiado largo (máximo 4000 caracteres)' }, { status: 400 });

  const admin = createAdminClient();

  // Freno simple contra abuso: máximo de comentarios por usuario por día
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from('comentarios').select('id', { count: 'exact', head: true })
    .eq('usuario_id', actor.user.id).gte('created_at', desde);
  if ((count ?? 0) >= MAX_POR_DIA)
    return NextResponse.json({ error: 'Llegaste al máximo de comentarios por hoy. Gracias por tu ayuda.' }, { status: 429 });

  const { data: prof } = await admin.from('profiles').select('nombre').eq('id', actor.user.id).maybeSingle();

  const { error } = await admin.from('comentarios').insert({
    usuario_id: actor.user.id,
    usuario_nombre: prof?.nombre ?? null,
    usuario_email: actor.user.email ?? null,
    rol: actor.rol,
    tipo,
    mensaje,
    pagina: String(body?.pagina ?? '').slice(0, 300) || null,
    navegador: String(body?.navegador ?? '').slice(0, 300) || null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// Admin/supervisor: ?contar=1 devuelve cuántos comentarios nuevos hay (para el globito del menú).
export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const { count } = await admin.from('comentarios').select('id', { count: 'exact', head: true }).eq('estado', 'nuevo');
  return NextResponse.json({ nuevos: count ?? 0 });
}

// Admin/supervisor: cambia el estado de un comentario y/o su nota interna.
export async function PATCH(req: Request) {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  let body: any;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  const { id, estado, nota_admin } = body ?? {};
  if (typeof id !== 'string') return NextResponse.json({ error: 'Falta el comentario' }, { status: 400 });

  const cambios: Record<string, any> = { actualizado_at: new Date().toISOString() };
  if (estado !== undefined) {
    if (!ESTADOS.includes(estado)) return NextResponse.json({ error: 'Estado inválido' }, { status: 400 });
    cambios.estado = estado;
  }
  if (nota_admin !== undefined) cambios.nota_admin = String(nota_admin).slice(0, 2000) || null;

  const admin = createAdminClient();
  const { error } = await admin.from('comentarios').update(cambios).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
