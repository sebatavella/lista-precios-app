import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import Image from 'next/image';

export default async function ClienteHomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from('profiles')
    .select('nombre')
    .eq('id', user?.id)
    .single();

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Bienvenida */}
      <div className="bg-brand text-white rounded-xl p-8 shadow-sm">
        <h1 className="text-3xl font-bold mb-2">¡Hola, {profile?.nombre || 'Cliente'}!</h1>
        <p className="text-blue-100">Bienvenido a tu portal de Hydrom. ¿Qué necesitás hacer hoy?</p>
      </div>

      {/* Accesos Directos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/cliente/lista" className="card hover:shadow-lg transition-all group border-t-4 border-brand">
          <div className="text-4xl mb-3">📖</div>
          <h2 className="font-semibold text-lg text-slate-800 group-hover:text-brand">Lista de Precios</h2>
          <p className="text-sm text-slate-500 mt-1">Ver productos y precios actualizados.</p>
        </Link>

        <Link href="/cliente/herramientas" className="card hover:shadow-lg transition-all group border-t-4 border-blue-500">
          <div className="text-4xl mb-3">🧮</div>
          <h2 className="font-semibold text-lg text-slate-800 group-hover:text-brand">Herramientas</h2>
          <p className="text-sm text-slate-500 mt-1">Calculadoras técnicas de hidráulica.</p>
        </Link>

        <Link href="/cliente/configuradores" className="card hover:shadow-lg transition-all group border-t-4 border-green-500">
          <div className="text-4xl mb-3">🛠️</div>
          <h2 className="font-semibold text-lg text-slate-800 group-hover:text-brand">Configuradores</h2>
          <p className="text-sm text-slate-500 mt-1">Armá tu producto a medida.</p>
        </Link>

        <Link href="/cliente/catalogos" className="card hover:shadow-lg transition-all group border-t-4 border-orange-500">
          <div className="text-4xl mb-3">📄</div>
          <h2 className="font-semibold text-lg text-slate-800 group-hover:text-brand">Catálogos Técnicos</h2>
          <p className="text-sm text-slate-500 mt-1">Descargá los brochures en PDF.</p>
        </Link>
      </div>

      {/* Sección de Novedades / Ofertas (Placeholder) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card">
          <h2 className="text-xl font-semibold mb-4 text-slate-800">📢 Novedades y Ofertas</h2>
          <div className="space-y-4">
            <div className="border-l-4 border-brand pl-4 py-2 bg-slate-50 rounded-r-lg">
              <div className="text-xs text-brand font-bold uppercase mb-1">Novedad</div>
              <h3 className="font-medium">Nuevos productos Oleoflex</h3>
              <p className="text-sm text-slate-500">Ya están disponibles las mangueras hidráulicas de la línea Oleoflex.</p>
            </div>
            <div className="border-l-4 border-green-500 pl-4 py-2 bg-slate-50 rounded-r-lg">
              <div className="text-xs text-green-600 font-bold uppercase mb-1">Oferta</div>
              <h3 className="font-medium">Descuento en Bombas G1A</h3>
              <p className="text-sm text-slate-500">Aprovechá un 10% extra en bombas G1A hasta fin de mes.</p>
            </div>
          </div>
        </div>

        <div className="card flex flex-col justify-between bg-slate-800 text-white">
          <div>
            <h2 className="text-xl font-semibold mb-2">📞 ¿Necesitás ayuda?</h2>
            <p className="text-sm text-slate-300">Contactá a tu vendedor o escribinos por WhatsApp.</p>
          </div>
          <a 
            href="https://wa.me/5491100000000" 
            target="_blank" 
            className="btn-primary bg-green-500 hover:bg-green-600 mt-4 text-center"
          >
            Contactar por WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}