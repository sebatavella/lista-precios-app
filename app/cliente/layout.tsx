'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CarritoProvider } from '@/lib/carrito';
import Link from 'next/link';
import Image from 'next/image';
import BotonComentarios from '@/app/components/BotonComentarios';
import { ShoppingCart, LayoutDashboard, LogOut } from 'lucide-react';

export default function ClienteLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const supabase = createClient();
  
  const [loading, setLoading] = useState(true);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [version, setVersion] = useState('Actual');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [esAdminCliente, setEsAdminCliente] = useState(false);
  const [esDistribuidor, setEsDistribuidor] = useState(false);
  const [esStaffVista, setEsStaffVista] = useState(false);
  const [perfilRolLabel, setPerfilRolLabel] = useState('Panel Distribuidor');
  const [userName, setUserName] = useState('');
  const [colorMarca, setColorMarca] = useState<string | null>(null);

  useEffect(() => {
    const checkUser = async () => {
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }

      const { data: profile } = await supabase.from('profiles').select('rol, nombre').eq('id', user.id).single();
      const rolesPermitidos = ['cliente', 'distribuidor', 'vendedor', 'admin', 'supervisor'];
      if (!profile || !rolesPermitidos.includes(profile.rol)) { router.replace('/'); return; }

      if (profile.rol === 'distribuidor' || profile.rol === 'vendedor') setEsDistribuidor(true);
      if (profile.rol === 'vendedor') setPerfilRolLabel('Mi Panel');
      if (profile.rol === 'admin' || profile.rol === 'supervisor') { setEsStaffVista(true); setPerfilRolLabel('Volver al panel'); }
      if (profile.nombre) setUserName(profile.nombre);

      const res = await fetch('/api/mi-perfil-cliente');
      if (res.ok) {
        const data = await res.json();
        if (data.esAdminCliente) setEsAdminCliente(true);
        if (data.logoUrl) setLogoUrl(data.logoUrl);
        if (data.colorPrimario) setColorMarca(data.colorPrimario);
        if (data.version) setVersion(data.version);
      }
      
      setLoading(false);
    };
    checkUser();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50"><p className="text-slate-500 animate-pulse">Cargando...</p></div>;
  }

  return (
    <CarritoProvider>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 sticky top-0 z-10" style={colorMarca ? { borderTop: `4px solid ${colorMarca}` } : undefined}>
          <div className="max-w-7xl mx-auto px-4 py-2 min-h-16 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/cliente/home" className="flex items-center gap-2 min-w-0 shrink-0 max-w-[75%] lg:max-w-[40%]">
              <Image src="/logo-hydrom.png" alt="Hydrom" width={140} height={50} className="h-10 sm:h-14 w-auto object-contain shrink-0" priority />
              {logoUrl && (
                <>
                  <span className="text-slate-300 text-xl">|</span>
                  <img src={logoUrl} alt="Distribuidor" className="h-9 sm:h-12 max-w-[110px] sm:max-w-[150px] min-w-0 object-contain" />
                </>
              )}
            </Link>
            
            <button type="button" className="lg:hidden ml-auto p-2 rounded-md border border-slate-200 text-slate-600"
              onClick={() => setMenuAbierto(o => !o)} aria-label="Menú" aria-expanded={menuAbierto}>
              {menuAbierto ? '✕' : '☰'}
            </button>
            <nav className={`${menuAbierto ? 'flex' : 'hidden'} lg:flex flex-col lg:flex-row items-start lg:items-center lg:flex-wrap lg:justify-end gap-3 lg:gap-x-4 lg:gap-y-1 text-sm w-full lg:w-auto lg:flex-1 pb-3 lg:pb-0`}
              onClick={() => setMenuAbierto(false)}>
              <Link href="/cliente/home" className="hover:text-brand">Inicio</Link>
              <Link href="/cliente/lista" className="hover:text-brand">Lista de Precios</Link>
              <Link href="/cliente/aplicaciones" className="hover:text-brand">Aplicaciones</Link>
              <Link href="/cliente/tomas-de-fuerza" className="hover:text-brand">Tomas de fuerza</Link>
              <Link href="/cliente/favoritos" className="hover:text-brand">Favoritos</Link>
              <Link href="/cliente/herramientas" className="hover:text-brand">Herramientas</Link>
              <Link href="/cliente/configuradores" className="hover:text-brand">Configuradores</Link>
              <Link href="/cliente/catalogos" className="hover:text-brand">Catálogos</Link>
              
              {esAdminCliente && !esDistribuidor && (
                <Link href="/cliente/equipo" className="hover:text-brand">Mi Equipo</Link>
              )}
              
              <Link href="/cliente/mis-pedidos" className="hover:text-brand">Mis Pedidos</Link>
              <Link href="/perfil" className="hover:text-brand">Mi Perfil</Link>

 {esStaffVista && (
                <Link href="/admin" className="btn-ghost border border-brand text-brand px-3 py-1.5 text-sm flex items-center gap-2 mr-2">
                  <LayoutDashboard size={16} /> {perfilRolLabel}
                </Link>
              )}

              {esDistribuidor && (
                <Link href="/distribuidor" className="btn-ghost border border-brand text-brand px-3 py-1.5 text-sm flex items-center gap-2 mr-2">
                  <LayoutDashboard size={16} /> {perfilRolLabel}
                </Link>
              )}

              <Link href="/cliente/carrito" className="btn-primary px-3 py-1.5 text-sm flex items-center gap-2">
                <ShoppingCart size={16} /> Carrito
              </Link>
              
              <span className="text-xs text-slate-500 font-medium border-l border-slate-200 pl-3 ml-1">
                {userName}
              </span>

              <button onClick={handleLogout} className="text-slate-400 hover:text-red-600 transition-colors ml-1" title="Cerrar Sesión">
                <LogOut size={18} />
              </button>
            </nav>
          </div>
        </header>
        
        <main className="flex-1 max-w-7xl w-full mx-auto p-4">{children}</main>
        <BotonComentarios />

        <footer className="border-t border-slate-200 bg-white mt-8">
          <div className="max-w-7xl mx-auto px-4 py-4 text-xs text-slate-500 flex flex-col md:flex-row justify-between gap-2">
            <div>
              <span className="font-medium text-slate-700">Hydrom Oleodinámica S.R.L.</span>
              <span className="mx-2">·</span>
              Lista de precios Rev. <span className="font-mono">{version}</span>
            </div>
            <div className="flex gap-4 items-center">
              <Link href="/terminos" target="_blank" className="hover:text-brand underline">Términos y Condiciones</Link>
              <span className="text-slate-300">|</span>
              <span>Precios de lista. IVA no incluido.</span>
            </div>
          </div>
        </footer>
      </div>
    </CarritoProvider>
  );
}