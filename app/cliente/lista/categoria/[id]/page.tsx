import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import GrillaProductos from '../../../components/GrillaProductos';
import { notFound } from 'next/navigation';
import { configuradorPorKey } from '@/lib/configuradores';

export default async function CategoriaPage({ 
  params,
  searchParams 
}: { 
  params: Promise<{ id: string }>;
  searchParams: Promise<{ moneda?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const moneda = sp.moneda || '';
  
  const { data: cat } = await supabase
    .from('categorias')
    .select('*')
    .eq('id', id)
    .single();
  
  if (!cat) return notFound();

  // El configurador se hereda de la categoría padre si esta no tiene uno propio
  let cfgKey: string | null = cat.configurador ?? null;
  if (!cfgKey && cat.parent_id) {
    const { data: padre } = await supabase.from('categorias').select('configurador').eq('id', cat.parent_id).maybeSingle();
    cfgKey = padre?.configurador ?? null;
  }
  const cfg = configuradorPorKey(cfgKey);

  const { data: subcats } = await supabase
    .from('categorias')
    .select('id, nombre')
    .eq('parent_id', cat.id)
    .order('nombre');

  let catIds = [cat.id];
  if (subcats && subcats.length > 0) {
    catIds = subcats.map(s => s.id);
  }

  let query = supabase
    .from('productos')
    .select('*')
    .in('categoria_id', catIds)
    .eq('activo', true)
    .order('nombre')
    .limit(100);

  if (moneda) {
    query = query.eq('moneda', moneda);
  }

  const { data: productos } = await query;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link href="/cliente/lista" className="hover:text-brand">Lista de Precios</Link>
        <span>/</span>
        <span className="text-slate-800 font-medium">{cat.nombre}</span>
      </div>

      {subcats && subcats.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Subcategorías</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {subcats.map(sub => (
              <Link 
                key={sub.id} 
                href={`/cliente/lista/categoria/${sub.id}${moneda ? `?moneda=${moneda}` : ''}`}
                className="card hover:border-brand text-sm font-medium p-3 text-center"
              >
                {sub.nombre}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Configurador asociado a la categoría (se define en Admin > Categorías) */}
      {cfg && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            <h3 className="font-semibold text-brand text-lg">¿Necesitás una configuración a medida?</h3>
            <p className="text-sm text-slate-600">{cfg.ctaDesc}</p>
          </div>
          <Link href={cfg.href} className="btn-primary bg-slate-800 hover:bg-slate-900 whitespace-nowrap flex items-center gap-2">
            {cfg.cta}
          </Link>
        </div>
      )}

      <div>
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-semibold">
            {subcats?.length ? 'Productos de la sección' : 'Productos'}
          </h2>
          
          {/* Filtro por Moneda */}
          <div className="flex gap-2 text-xs">
            <Link 
              href={`/cliente/lista/categoria/${cat.id}`} 
              className={`px-2 py-1 rounded-md ${!moneda ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
            >
              Todas
            </Link>
            <Link 
              href={`/cliente/lista/categoria/${cat.id}?moneda=ARS`} 
              className={`px-2 py-1 rounded-md ${moneda === 'ARS' ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
            >
              ARS
            </Link>
            <Link 
              href={`/cliente/lista/categoria/${cat.id}?moneda=USD`} 
              className={`px-2 py-1 rounded-md ${moneda === 'USD' ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
            >
              USD
            </Link>
          </div>
        </div>

        {/* BOTÓN DE DESCARGA DE LISTA DE PRECIOS */}
        <div className="mb-4">
          <a 
            href={`/api/listas-precios/${cat.id}/pdf`} 
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost inline-flex items-center gap-2 text-sm border border-slate-300 bg-white hover:bg-slate-50"
          >
            📄 Descargar Lista de Precios (PDF)
          </a>
        </div>
        
        <GrillaProductos productos={productos ?? []} />
      </div>
    </div>
  );
}