import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { enviarMail, esc, APP_URL } from '@/lib/mail';

export const runtime = 'nodejs';

// Avisa por mail a quienes aprueban que hay una solicitud nueva (ya con el email confirmado).
async function avisarAdmins(userId: string, email: string) {
  try {
    const destinos = (process.env.ADMIN_NOTIFY_EMAIL ?? '')
      .split(',').map(s => s.trim()).filter(Boolean);
    if (destinos.length === 0) return;

    const admin = createAdminClient();
    const { data: cli } = await admin
      .from('clientes').select('activo, telefono').eq('id', userId).maybeSingle();
    // Solo registros propios pendientes (los invitados nacen activos)
    if (!cli || cli.activo !== false) return;

    const { data: perfil } = await admin
      .from('profiles').select('nombre').eq('id', userId).maybeSingle();

    await enviarMail({
      to: destinos,
      subject: `Nueva solicitud de acceso: ${perfil?.nombre ?? email}`,
      html: `
        <h2>Nueva solicitud de acceso</h2>
        <p>Alguien confirmó su email y está esperando aprobación:</p>
        <ul>
          <li><b>Nombre / empresa:</b> ${esc(perfil?.nombre ?? '—')}</li>
          <li><b>Email:</b> ${esc(email)}</li>
          <li><b>Teléfono:</b> ${esc(cli.telefono ?? '—')}</li>
        </ul>
        <p>Entrá a <a href="${APP_URL}">${APP_URL}</a>, abrí la pantalla Clientes y tildá <b>Activo</b> para habilitarlo.</p>
      `,
    });
  } catch (e) {
    // Si el mail falla, la confirmación del usuario no se ve afectada
    console.error('No se pudo avisar a los admins', e);
  }
}

// Recibe el link del mail de confirmación y deja la sesión iniciada.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() { return cookieStore.getAll(); },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {}
          }
        }
      }
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) await avisarAdmins(user.id, user.email);
      return NextResponse.redirect(`${origin}/`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=confirmacion`);
}
