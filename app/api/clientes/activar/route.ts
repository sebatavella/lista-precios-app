import { getActor, distribuidorEfectivoId } from '@/lib/authz';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { enviarMail, esc, APP_URL } from '@/lib/mail';

export const runtime = 'nodejs';

// Activa o desactiva a un cliente. Si pasa de pendiente a activo, le avisa por mail.
export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  let body: any;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  const { id, activo } = body ?? {};
  if (typeof id !== 'string' || typeof activo !== 'boolean') {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  }

  const { data: yo } = await admin.from('profiles').select('rol').eq('id', user.id).maybeSingle();
  const { data: cli } = await admin
    .from('clientes').select('email, activo, distribuidor_id').eq('id', id).maybeSingle();
  if (!cli) return NextResponse.json({ error: 'Usuario inexistente' }, { status: 404 });

  const esStaff = !!yo && ['admin', 'supervisor'].includes(yo.rol);
  const actorX = await getActor();
  const distId = actorX ? await distribuidorEfectivoId(actorX) : null;
  const esSuDistribuidor = (yo?.rol === 'distribuidor' && cli.distribuidor_id === user.id) || (!!distId && cli.distribuidor_id === distId);
  if (!esStaff && !esSuDistribuidor) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const { error } = await admin.from('clientes').update({ activo }).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Aviso al usuario solo cuando pasa de pendiente a aprobado
  let mailEnviado: boolean | null = null;
  if (activo && cli.activo === false) {
    try {
      const { data: perfil } = await admin
        .from('profiles').select('nombre').eq('id', id).maybeSingle();
      await enviarMail({
        to: cli.email,
        subject: 'Tu cuenta fue aprobada · Hydrom Listas y Pedidos',
        html: `
          <h2>¡Tu cuenta fue aprobada!</h2>
          <p>Hola${perfil?.nombre ? ' ' + esc(perfil.nombre) : ''}, ya podés ingresar al sistema de Listas y Pedidos de Hydrom Oleodinámica S.R.L.</p>
          <p><a href="${APP_URL}/login">Ingresar al sistema</a></p>
          <p>Usá el email y la contraseña con los que te registraste.</p>
        `,
      });
      mailEnviado = true;
    } catch (e) {
      console.error('No se pudo avisar al usuario', e);
      mailEnviado = false;
    }
  }

  return NextResponse.json({ ok: true, mailEnviado });
}
