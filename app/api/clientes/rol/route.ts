import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

const ROLES = ['cliente', 'distribuidor', 'ingenieria', 'supervisor', 'admin'];

// Cambia el rol de un usuario. Solo lo puede hacer un admin.
export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { data: yo } = await admin.from('profiles').select('rol').eq('id', user.id).maybeSingle();
  if (yo?.rol !== 'admin') {
    return NextResponse.json({ error: 'Solo un admin puede cambiar roles' }, { status: 403 });
  }

  let body: any;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  const { id, rol } = body ?? {};
  if (typeof id !== 'string' || !ROLES.includes(rol)) {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  }
  if (id === user.id && rol !== 'admin') {
    return NextResponse.json({ error: 'No podés quitarte a vos mismo el rol de admin' }, { status: 400 });
  }

  const { data: cliente } = await admin.from('clientes').select('id').eq('id', id).maybeSingle();
  if (!cliente) return NextResponse.json({ error: 'Usuario inexistente' }, { status: 404 });

  // upsert con id + rol: si ya hay perfil, conserva el nombre; si no hay, lo crea
  const { error } = await admin.from('profiles').upsert({ id, rol }, { onConflict: 'id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
