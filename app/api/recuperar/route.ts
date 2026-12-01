import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generarLinkPassword } from '@/lib/acceso';
import { enviarMail, esc, APP_URL } from '@/lib/mail';

export const runtime = 'nodejs';

// "Olvidé mi contraseña": manda un link para elegir una nueva.
// Siempre responde lo mismo, exista o no el email, para no revelar quién tiene cuenta.
const ultimos = new Map<string, number>(); // freno básico: 1 pedido por email por minuto

export async function POST(req: Request) {
  const respuesta = NextResponse.json({ ok: true });
  let email = '';
  try { email = String((await req.json())?.email ?? '').trim().toLowerCase(); } catch { return respuesta; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return respuesta;

  const ahora = Date.now();
  if ((ultimos.get(email) ?? 0) > ahora - 60_000) return respuesta;
  ultimos.set(email, ahora);
  if (ultimos.size > 500) ultimos.clear();

  try {
    const admin = createAdminClient();
    const { data: cli } = await admin.from('clientes').select('id, activo').ilike('email', email).maybeSingle();
    // Solo cuentas existentes y habilitadas (las pendientes de aprobación no entran igual)
    if (!cli || cli.activo !== true) return respuesta;
    const { data: perfil } = await admin.from('profiles').select('nombre').eq('id', cli.id).maybeSingle();

    const link = await generarLinkPassword(admin, email);
    await enviarMail({
      to: email,
      subject: 'Recuperá tu contraseña - Hydrom Listas y Pedidos',
      html: `
        <h2>Recuperar contraseña</h2>
        <p>Hola${perfil?.nombre ? ' ' + esc(perfil.nombre) : ''}, pediste elegir una contraseña nueva.</p>
        <p><a href="${link}">Elegir mi nueva contraseña</a></p>
        <p>El link es personal y tiene vencimiento. Si no lo pediste vos, ignorá este mail: tu contraseña actual sigue igual.</p>
        <p>Ingresás desde <a href="${APP_URL}/login">${APP_URL}/login</a></p>
      `,
    });
  } catch (e) {
    console.error('Recuperar contraseña', e);
  }
  return respuesta;
}
