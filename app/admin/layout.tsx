'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import Image from 'next/image';
import BotonComentarios from '@/app/components/BotonComentarios';

// Menú del panel agrupado en secciones desplegables. Inicio va suelto, arriba.
const GRUPOS: { titulo: string; links: [string, string][] }[] = [
  { titulo: 'Ventas', links: [
    ['Pedidos', '/admin/pedidos'],
    ['Cotizaciones', '/admin/cotizaciones'],
    ['Clientes', '/admin/clientes'],
    ['Vendedores', '/admin/vendedores'],
    ['Reglas de descuento', '/admin/reglas'],
  ] },
  { titulo: 'Gestión comercial', links: [
    ['Cartera', '/admin/cartera'],
    ['Rutas', '/admin/rutas'],
    ['Seguimiento', '/admin/seguimiento'],
    ['Indicadores', '/admin/indicadores'],
  ] },
  { titulo: 'Lista de precios', links: [
    ['Productos', '/admin/productos'],
    ['Importar', '/admin/productos/importar'],
    ['Precios', '/admin/precios'],
    ['Versiones', '/admin/versiones'],
    ['Categorías', '/admin/categorias'],
    ['Novedades', '/admin/novedades'],
  ] },
  { titulo: 'Fotos y catálogos', links: [
    ['Subir fotos', '/admin/productos/fotos'],
    ['Fotos de categorías', '/admin/categorias/fotos'],
    ['Logos de marcas', '/admin/aplicaciones/logos'],
    ['Catálogos PDF', '/admin/catalogos-tecnicos'],
    ['Datos de herramientas', '/admin/catalogos'],
  ] },
  { titulo: 'Ingeniería', links: [
    ['Codificador', '/admin/codificador'],
    ['Tomas de fuerza', '/admin/tomas-de-fuerza'],
  ] },
  { titulo: 'Soporte', links: [
    ['Solicitudes', '/admin/solicitudes'],
    ['Comentarios', '/admin/comentarios'],
    ['Uso', '/admin/uso'],
  ] },
];
const CLAVE_MENU = 'adminMenuAbierto';

// Secciones de Ingeniería de producto
const INGENIERIA = ['/admin/codificador', '/admin/productos/fotos', '/admin/catalogos-tecnicos', '/admin/catalogos'];

// Secciones que el supervisor no ve (precios, descuentos, reglas)
const SOLO_ADMIN = ['/admin/productos', '/admin/productos/importar', '/admin/precios', '/admin/reglas', '/admin/versiones', '/admin/solicitudes'];
const esSoloAdmin = (ruta: string) =>
  SOLO_ADMIN.some(r => ruta === r || ruta.startsWith(r + '/')) && !ruta.startsWith('/admin/productos/fotos');

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [rol, setRol] = useState<string>('');
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [pendientes, setPendientes] = useState(0);
  const [solicPend, setSolicPend] = useState(0);
  const [comentNuevos, setComentNuevos] = useState(0);
  const [userName, setUserName] = useState('');
  // Secciones desplegadas: se recuerdan en el navegador; la de la página actual siempre se abre
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  useEffect(() => { try { setAbiertos(JSON.parse(localStorage.getItem(CLAVE_MENU) || '{}')); } catch {} }, []);
  function alternar(titulo: string, abierto: boolean) {
    setAbiertos(a => { const n = { ...a, [titulo]: !abierto }; try { localStorage.setItem(CLAVE_MENU, JSON.stringify(n)); } catch {} return n; });
  }

  useEffect(() => {
    const checkUser = async () => {
      await new Promise(resolve => setTimeout(resolve, 500));
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }

      const { data: profile } = await supabase.from('profiles').select('rol, nombre').eq('id', user.id).single();
      if (!profile || !['admin', 'supervisor', 'ingenieria'].includes(profile.rol)) { router.replace('/'); return; }
      
      if (profile?.nombre) setUserName(profile.nombre);
      setRol(profile.rol);

      const { count } = profile.rol === 'ingenieria' ? { count: 0 } : await supabase.from('pedidos').select('*', { count: 'exact', head: true }).eq('estado', 'pendiente').eq('tipo_documento', 'pedido');
      setPendientes(count || 0);
      if (profile.rol === 'admin') {
        const r = await fetch('/api/solicitudes-configurador/pendientes').then(x => x.ok ? x.json() : null).catch(() => null);
        setSolicPend(r?.pendientes ?? 0);
      }
      if (profile.rol === 'admin' || profile.rol === 'supervisor') {
        const c = await fetch('/api/comentarios').then(x => x.ok ? x.json() : null).catch(() => null);
        setComentNuevos(c?.nuevos ?? 0);
      }
      setLoading(false);
    };
    checkUser();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  const esSupervisor = rol === 'supervisor';
  useEffect(() => {
    if (!loading && esSupervisor && esSoloAdmin(pathname)) router.replace('/admin');
  }, [loading, esSupervisor, pathname]);
  const esIngenieria = rol === 'ingenieria';
  const visible = (href: string) => esIngenieria ? INGENIERIA.includes(href) : esSupervisor ? !esSoloAdmin(href) : true;
  const gruposVisibles = GRUPOS.map(g => ({ ...g, links: g.links.filter(([, href]) => visible(href)) })).filter(g => g.links.length > 0);
  // El link activo es el más específico que coincide con la ruta (Productos vs. Productos > Importar)
  const todos = gruposVisibles.flatMap(g => g.links.map(([, h]) => h));
  const activo = todos.filter(h => pathname === h || pathname.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0] ?? (pathname === '/admin' ? '/admin' : '');
  const badge = (label: string) => label === 'Solicitudes' ? solicPend : label === 'Comentarios' ? comentNuevos : label === 'Pedidos' ? pendientes : 0;

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><p className="text-slate-500 animate-pulse">Verificando acceso...</p></div>;

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="w-56 border-r border-slate-200 bg-white p-4 flex flex-col">
        <div className="mb-6">
          <Image src="/logo-hydrom.png" alt="Hydrom" width={140} height={50} className="object-contain" priority />
          <p className="text-[10px] text-slate-400 uppercase tracking-wider mt-1">{esIngenieria ? 'Ingeniería de producto' : esSupervisor ? 'Panel de Supervisión' : 'Panel de Administración'}</p>
        </div>

        <div className="space-y-0.5 flex-1 overflow-y-auto">
          {!esIngenieria && (
            <Link href="/admin" className={`block rounded px-3 py-2 text-sm transition-colors ${activo === '/admin' ? 'bg-blue-50 text-brand font-medium' : 'text-slate-600 hover:bg-slate-100 hover:text-brand'}`}>Inicio</Link>
          )}
          {gruposVisibles.map(g => {
            const tieneActivo = g.links.some(([, h]) => h === activo);
            const abierto = tieneActivo || !!abiertos[g.titulo] || gruposVisibles.length === 1;
            const totalBadges = g.links.reduce((a, [l]) => a + badge(l), 0);
            return (
              <div key={g.titulo}>
                <button type="button" onClick={() => !tieneActivo && alternar(g.titulo, abierto)}
                  className="w-full flex items-center justify-between rounded px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:bg-slate-50">
                  <span className="flex items-center gap-1.5"><span className={`inline-block transition-transform ${abierto ? 'rotate-90' : ''}`}>›</span>{g.titulo}</span>
                  {!abierto && totalBadges > 0 && <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{totalBadges}</span>}
                </button>
                {abierto && (
                  <div className="ml-2 border-l border-slate-100 pl-1 space-y-0.5 mb-1">
                    {g.links.map(([label, href]) => (
                      <Link key={href} href={href}
                        className={`rounded px-3 py-1.5 text-sm transition-colors flex justify-between items-center ${href === activo ? 'bg-blue-50 text-brand font-medium' : 'text-slate-600 hover:bg-slate-100 hover:text-brand'}`}>
                        <span>{label}</span>
                        {badge(label) > 0 && <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{badge(label)}</span>}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-auto pt-4 border-t border-slate-200 space-y-2">
          <div className="text-xs text-slate-500 mb-2">Logueado como: <b>{userName || (esSupervisor ? 'Supervisor' : 'Admin')}</b></div>
          
          {!esIngenieria && <Link href="/cliente/home" className="block rounded px-3 py-2 text-sm text-brand hover:bg-blue-50 border border-brand/20 font-medium text-center">
            🛒 Vista de cliente
          </Link>}

          <Link href="/perfil" className="block rounded px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
            👤 Mi Perfil
          </Link>
          
          {!esSupervisor && !esIngenieria && <a href="/api/respaldo" download className="block rounded px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 text-center">💾 Copia de seguridad</a>}
          {!esSupervisor && !esIngenieria && <a href="/api/export" download className="block rounded px-3 py-2 text-sm text-brand hover:bg-blue-50 border border-brand/20 font-medium text-center">
            📥 Exportar a Excel
          </a>}
          <button onClick={handleLogout} className="w-full text-left rounded px-3 py-2 text-sm text-red-600 hover:bg-red-50 font-medium">
            🚪 Cerrar Sesión
          </button>
        </div>
      </aside>
      <main className="flex-1 p-6">{children}</main>
      <BotonComentarios />
    </div>
  );
}