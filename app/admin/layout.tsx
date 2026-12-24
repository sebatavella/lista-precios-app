'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import Image from 'next/image';
import BotonComentarios from '@/app/components/BotonComentarios';

const links: [string, string][] = [
  ['Inicio', '/admin'],
  ['Productos', '/admin/productos'],
  ['Importar', '/admin/productos/importar'],
  ['Precios', '/admin/precios'],
  ['Subir Fotos', '/admin/productos/fotos'],
  ['Categorías', '/admin/categorias'],
  ['Fotos de categorías', '/admin/categorias/fotos'],
  ['Logos de marcas', '/admin/aplicaciones/logos'],
  ['Tomas de fuerza', '/admin/tomas-de-fuerza'],
  ['Reglas', '/admin/reglas'],
  ['Clientes', '/admin/clientes'],
  ['Cartera', '/admin/cartera'],
  ['Rutas', '/admin/rutas'],
  ['Seguimiento', '/admin/seguimiento'],
  ['Indicadores', '/admin/indicadores'],
  ['Vendedores', '/admin/vendedores'],
  ['Pedidos', '/admin/pedidos'],
  ['Cotizaciones', '/admin/cotizaciones'],
  ['Solicitudes', '/admin/solicitudes'],
  ['Comentarios', '/admin/comentarios'],
  ['Uso', '/admin/uso'],
  ['Codificador', '/admin/codificador'],
  ['Versiones', '/admin/versiones'],
  ['Novedades', '/admin/novedades'],
  ['Catálogos PDF', '/admin/catalogos-tecnicos'],
  ['Datos de Herramientas', '/admin/catalogos']
];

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
  const linksVisibles = esIngenieria
    ? links.filter(([, href]) => INGENIERIA.includes(href))
    : esSupervisor ? links.filter(([, href]) => !esSoloAdmin(href)) : links;

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><p className="text-slate-500 animate-pulse">Verificando acceso...</p></div>;

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="w-56 border-r border-slate-200 bg-white p-4 flex flex-col">
        <div className="mb-6">
          <Image src="/logo-hydrom.png" alt="Hydrom" width={140} height={50} className="object-contain" priority />
          <p className="text-[10px] text-slate-400 uppercase tracking-wider mt-1">{esIngenieria ? 'Ingeniería de producto' : esSupervisor ? 'Panel de Supervisión' : 'Panel de Administración'}</p>
        </div>

        <div className="space-y-1 flex-1">
          {linksVisibles.map(([label, href]) => (
            <Link key={href} href={href}
                  className="block rounded px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-brand transition-colors flex justify-between items-center">
              <span>{label}</span>
              {label === 'Solicitudes' && solicPend > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{solicPend}</span>
              )}
              {label === 'Comentarios' && comentNuevos > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{comentNuevos}</span>
              )}
              {label === 'Pedidos' && pendientes > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{pendientes}</span>
              )}
            </Link>
          ))}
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