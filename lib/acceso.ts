import { enviarMail, esc, APP_URL } from '@/lib/mail';

// Genera un link de un solo uso para que la persona elija su contraseña.
// La página /establecer-password canjea el token recién cuando la persona envía el formulario,
// así los antivirus o filtros de mail que "abren" los links no lo consumen.
export async function generarLinkPassword(admin: any, email: string): Promise<string> {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email });
  const hash = data?.properties?.hashed_token;
  if (error || !hash) throw new Error(error?.message ?? 'No se pudo generar el enlace');
  return `${APP_URL}/establecer-password?token_hash=${encodeURIComponent(hash)}`;
}

// Genera el link y lo manda por mail. Si el mail falla, devuelve el link para pasarlo a mano.
export async function enviarAcceso(
  admin: any, email: string, nombre?: string | null
): Promise<{ link: string; mailEnviado: boolean }> {
  const link = await generarLinkPassword(admin, email);
  try {
    await enviarMail({
      to: email,
      subject: 'Tu acceso a Hydrom Listas y Pedidos',
      html: `
        <h2>Tu acceso a Listas y Pedidos</h2>
        <p>Hola${nombre ? ' ' + esc(nombre) : ''}, te damos acceso al sistema de Listas y Pedidos de Hydrom Oleodinámica S.R.L.</p>
        <p>Para empezar, elegí tu contraseña:</p>
        <p><a href="${link}">Elegir mi contraseña</a></p>
        <p>El link es personal y tiene vencimiento. Si no funciona, pedinos que te lo reenviemos.</p>
        <p>Una vez creada tu contraseña, ingresás siempre desde <a href="${APP_URL}/login">${APP_URL}/login</a> con tu email.</p>
      `,
    });
    return { link, mailEnviado: true };
  } catch (e) {
    console.error('No se pudo enviar el mail de acceso', e);
    return { link, mailEnviado: false };
  }
}
