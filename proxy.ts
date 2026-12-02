import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        }
      }
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  // Usuario logueado: si su cuenta está desactivada (activo = false), va a /pendiente
  if (user && !path.startsWith('/auth')) {
    const { data: cliente, error } = await supabase
      .from('clientes')
      .select('activo')
      .eq('id', user.id)
      .maybeSingle();

    // Si la consulta falla, no bloquear a nadie. Si no hay fila en clientes, tampoco.
    if (!error) {
      const pendiente = cliente?.activo === false;

      if (pendiente && path !== '/pendiente' && path !== '/login') {
        const url = request.nextUrl.clone();
        url.pathname = '/pendiente';
        url.search = '';
        const redirect = NextResponse.redirect(url);
        response.cookies.getAll().forEach(c => redirect.cookies.set(c));
        return redirect;
      }

      if (!pendiente && path === '/pendiente') {
        const url = request.nextUrl.clone();
        url.pathname = '/';
        url.search = '';
        const redirect = NextResponse.redirect(url);
        response.cookies.getAll().forEach(c => redirect.cookies.set(c));
        return redirect;
      }
    }
  }

  // Panel /admin: se controla acá, del lado del servidor, antes de que se arme ninguna pantalla.
  // (El layout del panel es solo visual; no protege los datos.)
  if (path === '/admin' || path.startsWith('/admin/')) {
    const ir = (destino: string) => {
      const url = request.nextUrl.clone();
      url.pathname = destino;
      url.search = '';
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach(c => redirect.cookies.set(c));
      return redirect;
    };
    if (!user) return ir('/login');
    const { data: prof } = await supabase.from('profiles').select('rol').eq('id', user.id).maybeSingle();
    const rol = prof?.rol;
    if (rol === 'ingenieria') {
      const permitidas = ['/admin/codificador', '/admin/productos/fotos', '/admin/catalogos-tecnicos', '/admin/catalogos'];
      if (path === '/admin' || path === '/admin/') return ir('/admin/codificador');
      if (!permitidas.some(r => path === r || path.startsWith(r + '/'))) return ir('/admin/codificador');
    } else if (rol !== 'admin' && rol !== 'supervisor') {
      return ir('/');
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']
};
