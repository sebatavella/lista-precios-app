import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';

export default async function ClienteHomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from('profiles')
    .select('nombre')
    .eq('id', user?.id)
    .single();

  // Novedades y WhatsApp: se leen en el servidor (el admin las carga desde Admin > Novedades)
  const admin = createAdminClient();
  const [{ data: novedades }, { data: cfgWa }, { data: cli }] = await Promise.all([
    admin.from('novedades').select('id, tipo, titulo, texto').eq('activo', true).order('created_at', { ascending: false }).limit(6),
    admin.from('config').select('value').eq('key', 'whatsapp_contacto').maybeSingle(),
    admin.from('clientes').select('vendedor_id').eq('id', user?.id ?? '').maybeSingle(),
  ]);
  let waNum = String(cfgWa?.value ?? '').replace(/\D/g, '');
  if (cli?.vendedor_id) {
    const { data: v } = await admin.from('vendedores').select('telefono_whatsapp').eq('id', cli.vendedor_id).maybeSingle();
    const n = String(v?.telefono_whatsapp ?? '').replace(/\D/g, '');
    if (n) waNum = n;
  }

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
            {(novedades ?? []).map(n => (
              <div key={n.id} className={`border-l-4 pl-4 py-2 bg-slate-50 rounded-r-lg ${n.tipo === 'oferta' ? 'border-green-500' : 'border-brand'}`}>
                <div className={`text-xs font-bold uppercase mb-1 ${n.tipo === 'oferta' ? 'text-green-600' : 'text-brand'}`}>{n.tipo === 'oferta' ? 'Oferta' : 'Novedad'}</div>
                <h3 className="font-medium">{n.titulo}</h3>
                {n.texto && <p className="text-sm text-slate-500">{n.texto}</p>}
              </div>
            ))}
            {(!novedades || novedades.length === 0) && <p className="text-sm text-slate-400">Por ahora no hay novedades.</p>}
          </div>
        </div>

        <div className="card flex flex-col justify-between bg-slate-800 text-white">
          <div>
            <h2 className="text-xl font-semibold mb-2">📞 ¿Necesitás ayuda?</h2>
            <p className="text-sm text-slate-300">Contactá a tu vendedor o escribinos por WhatsApp.</p>
          </div>
          {waNum && <a 
            href={`https://wa.me/${waNum}`} 
            target="_blank" 
            className="btn-primary bg-green-500 hover:bg-green-600 mt-4 text-center"
          >
            Contactar por WhatsApp
          </a>}
        </div>
      </div>
    </div>
  );
}