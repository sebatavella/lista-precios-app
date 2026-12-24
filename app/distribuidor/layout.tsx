'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import Image from 'next/image';
import BotonComentarios from '@/app/components/BotonComentarios';

export default function DistribuidorLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [logoDistribuidor, setLogoDistribuidor] = useState<string | null>(null);
  const [userName, setUserName] = useState('');
  const [esVendedor, setEsVendedor] = useState(false);
  const [adminEmpresa, setAdminEmpresa] = useState(false);
  const [esBackoffice, setEsBackoffice] = useState(false);
  const [esVendedorHydrom, setEsVendedorHydrom] = useState(false);
  const [colorMarca, setColorMarca] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.replace('/login'); return; }
      
      supabase.from('profiles').select('rol, nombre').eq('id', user.id).single().then(({ data: profile }) => {
        if (profile?.rol !== 'distribuidor' && profile?.rol !== 'vendedor') { router.replace('/'); return; }
        if (profile.rol === 'vendedor') setEsVendedor(true);
        
        if (profile?.nombre) setUserName(profile.nombre);
        
        fetch('/api/mi-perfil-cliente').then(r => r.ok ? r.json() : null).then(d => {
          if (d?.adminEmpresa) setAdminEmpresa(true);
          if (d?.esBackoffice) setEsBackoffice(true);
          if (d?.esVendedorHydrom) setEsVendedorHydrom(true);
          if (d?.logoUrl) setLogoDistribuidor(d.logoUrl);
          if (d?.colorPrimario) setColorMarca(d.colorPrimario);
          setLoading(false);
        }).catch(() => setLoading(false));
      });
    });
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><p className="text-slate-500 animate-pulse">Cargando panel...</p></div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200" style={colorMarca ? { borderTop: `4px solid ${colorMarca}` } : undefined}>
        <div className="max-w-7xl mx-auto px-4 py-2 min-h-20 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/distribuidor" className="flex items-center gap-3 min-w-0 shrink-0 max-w-[75%] lg:max-w-[40%]">
            <Image src="/logo-hydrom.png" alt="Hydrom" width={120} height={60} className="h-10 sm:h-14 w-auto object-contain shrink-0" priority />
            {logoDistribuidor && (
              <>
                <span className="text-slate-300 text-xl">|</span>
                <img src={logoDistribuidor} alt="Distribuidor" className="h-9 sm:h-12 max-w-[110px] sm:max-w-[150px] min-w-0 object-contain" />
              </>
            )}
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider hidden sm:block mt-1">{esVendedor ? (adminEmpresa ? 'Administrador' : 'Vendedor') : 'Distribuidor'}</span>
          </Link>
          
          <button type="button" className="lg:hidden ml-auto p-2 rounded-md border border-slate-200 text-slate-600"
            onClick={() => setMenuAbierto(o => !o)} aria-label="Menú" aria-expanded={menuAbierto}>
            {menuAbierto ? '✕' : '☰'}
          </button>
          <nav className={`${menuAbierto ? 'flex' : 'hidden'} lg:flex flex-col lg:flex-row items-start lg:items-center lg:flex-wrap lg:justify-end gap-3 lg:gap-x-4 lg:gap-y-1 text-sm w-full lg:w-auto lg:flex-1 pb-3 lg:pb-0`}
            onClick={() => setMenuAbierto(false)}>
            <Link href="/cliente/home" className="hover:text-brand">Inicio</Link>
            {esVendedorHydrom && <Link href="/distribuidor/semana" className="hover:text-brand font-medium">Mi semana</Link>}
            {esVendedorHydrom && <Link href="/distribuidor/cartera" className="hover:text-brand">Mi cartera</Link>}
            {esVendedorHydrom && <Link href="/distribuidor/indicadores" className="hover:text-brand">Mis indicadores</Link>}
            <Link href="/distribuidor" className="hover:text-brand">Mis Clientes</Link>
            {(!esVendedor || adminEmpresa) && <Link href="/distribuidor/equipo" className="hover:text-brand">Mi Equipo</Link>}
            <Link href="/distribuidor/cotizaciones" className="hover:text-brand">Cotizaciones</Link>
            {esBackoffice && <Link href="/distribuidor/cargar" className="hover:text-brand">Pedidos a cargar</Link>}
            {!esVendedor && <Link href="/distribuidor/configuracion" className="hover:text-brand">Mi Marca</Link>}
            <Link href="/cliente/lista" className="hover:text-brand">Lista de Precios</Link>
            <Link href="/cliente/aplicaciones" className="hover:text-brand">Aplicaciones</Link>
            <Link href="/cliente/tomas-de-fuerza" className="hover:text-brand">Tomas de fuerza</Link>
            <Link href="/cliente/favoritos" className="hover:text-brand">Favoritos</Link>
            <Link href="/perfil" className="hover:text-brand">Mi Perfil</Link>
            <Link href="/cliente/carrito" className="btn-primary px-3 py-1.5 text-sm">Carrito</Link>
            <div className="text-xs text-slate-500 border-l border-slate-200 pl-4 ml-2">
              <b>{userName || (esVendedor ? 'Vendedor' : 'Distribuidor')}</b>
            </div>
            <button onClick={handleLogout} className="text-red-500 hover:text-red-700 font-medium ml-2">Salir</button>
          </nav>
        </div>
      </header>
      <main className="max-w-7xl mx-auto p-4">{children}</main>
      <BotonComentarios />
    </div>
  );
}