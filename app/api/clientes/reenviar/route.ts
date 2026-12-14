import { getActor, distribuidorEfectivoId } from '@/lib/authz';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { enviarAcceso } from '@/lib/acceso';

export const runtime = 'nodejs';

// Reenvía el mail con el link para elegir (o cambiar) la contraseña.
export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  let body: any;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  const { id } = body ?? {};
  if (typeof id !== 'string') {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  }

  const { data: yo } = await admin.from('profiles').select('rol').eq('id', user.id).maybeSingle();
  const { data: cli } = await admin
    .from('clientes').select('email, distribuidor_id').eq('id', id).maybeSingle();
  if (!cli) return NextResponse.json({ error: 'Usuario inexistente' }, { status: 404 });

  const esStaff = !!yo && ['admin', 'supervisor'].includes(yo.rol);
  const actorX = await getActor();
  const distId = actorX ? await distribuidorEfectivoId(actorX) : null;
  const esSuDistribuidor = (yo?.rol === 'distribuidor' && cli.distribuidor_id === user.id) || (!!distId && cli.distribuidor_id === distId);
  if (!esStaff && !esSuDistribuidor) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const { data: perfil } = await admin.from('profiles').select('nombre').eq('id', id).maybeSingle();

  try {
    const r = await enviarAcceso(admin, cli.email, perfil?.nombre);
    return NextResponse.json({
      ok: true,
      mailEnviado: r.mailEnviado,
      linkAcceso: r.mailEnviado ? null : r.link,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'No se pudo generar el enlace' }, { status: 500 });
  }
}
