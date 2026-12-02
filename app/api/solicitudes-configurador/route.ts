import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import { CONFIGURADOR_KEYS } from '@/lib/configuradores';
import { enviarMail, esc, APP_URL } from '@/lib/mail';

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!actor.activo && !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const configurador = String(body.configurador ?? '');
  const codigo = String(body.codigo ?? '').trim().toUpperCase();
  if (!CONFIGURADOR_KEYS.includes(configurador as any))
    return NextResponse.json({ error: 'Configurador inválido' }, { status: 400 });
  if (codigo.length < 3 || codigo.length > 300)
    return NextResponse.json({ error: 'Código inválido' }, { status: 400 });

  const admin = createAdminClient();

  // Si mientras tanto la combinación ya existe, no hace falta solicitar nada
  const { data: yaExiste } = await admin.from('productos').select('id')
    .eq('codigo_configurador', codigo).eq('activo', true).maybeSingle();
  if (yaExiste) return NextResponse.json({ error: 'Esa combinación ya está disponible. Volvé a buscarla.' }, { status: 409 });

  const { data: previa } = await admin.from('solicitudes_configurador').select('id')
    .eq('configurador', configurador).eq('codigo', codigo).eq('cliente_id', actor.user.id).eq('estado', 'pendiente').maybeSingle();
  if (previa) return NextResponse.json({ ok: true, yaSolicitada: true });

  const { error } = await admin.from('solicitudes_configurador').insert({
    configurador, codigo, cliente_id: actor.user.id,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Aviso por mail a Hydrom (opcional: solo si está definido SOLICITUDES_MAIL_TO)
  const to = process.env.SOLICITUDES_MAIL_TO;
  if (to) {
    try {
      await enviarMail({
        to: to.split(',').map(s => s.trim()).filter(Boolean),
        subject: `Nueva solicitud de código: ${codigo}`,
        html: `<p>${esc(actor.user.email)} solicitó código y precio para <b>${esc(codigo)}</b> (${esc(configurador)}).</p>
               <p><a href="${APP_URL}/admin/solicitudes">Ver solicitudes</a></p>`,
      });
    } catch { /* el aviso es opcional */ }
  }
  return NextResponse.json({ ok: true });
}
