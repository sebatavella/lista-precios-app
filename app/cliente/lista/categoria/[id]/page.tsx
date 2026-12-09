import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import GrillaProductos from '../../../components/GrillaProductos';
import { notFound } from 'next/navigation';
import { configuradorPorKey } from '@/lib/configuradores';
import { Search, X } from 'lucide-react';
import BotonVolver from '../../../components/BotonVolver';

export default async function CategoriaPage({ 
  params,
  searchParams 
}: { 
  params: Promise<{ id: string }>;
  searchParams: Promise<{ moneda?: string; q?: string; pagina?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const moneda = sp.moneda || '';
  const q = sp.q?.trim() ?? '';
  const POR_PAGINA = 60;
  const pagina = Math.max(1, parseInt(sp.pagina ?? '1', 10) || 1);
  // Se quitan los caracteres que rompen el filtro de PostgREST (coma, paréntesis, comodines)
  const qSeguro = q.replace(/[,()%*\\]/g, ' ').trim();
  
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
    .select('id, nombre, imagen_url, color')
    .eq('parent_id', cat.id)
    .order('orden')
    .order('nombre');

  // Árbol completo de categorías (tabla chica): sirve para armar el camino
  // hacia arriba y para juntar todas las descendientes hacia abajo.
  const { data: todas } = await supabase.from('categorias').select('id, nombre, parent_id');
  const porId = new Map((todas ?? []).map(c => [c.id, c]));

  const camino: { id: string; nombre: string }[] = [];
  let actual = porId.get(cat.parent_id ?? '');
  while (actual) {
    camino.unshift({ id: actual.id, nombre: actual.nombre });
    actual = actual.parent_id ? porId.get(actual.parent_id) : undefined;
  }
  const hrefPadre = cat.parent_id
    ? `/cliente/lista/categoria/${cat.parent_id}`
    : '/cliente/lista';

  const catIds: string[] = [cat.id];
  for (let i = 0; i < catIds.length; i++) {
    for (const c of todas ?? []) {
      if (c.parent_id === catIds[i] && !catIds.includes(c.id)) catIds.push(c.id);
    }
  }

  const base = `/cliente/lista/categoria/${cat.id}`;
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const t = p.toString();
    return t ? `?${t}` : '';
  };

  // Categoría con subcategorías y sin búsqueda: solo se muestran las subcategorías
  // (y los productos cargados directamente en esta categoría, si los hay).
  // Con búsqueda, o en una categoría final, se incluyen todas las descendientes.
  const tieneSubcats = (subcats?.length ?? 0) > 0;
  const idsProductos = q || !tieneSubcats ? catIds : [cat.id];

  let query = supabase
    .from('productos')
    .select('*', { count: 'exact' })
    .in('categoria_id', idsProductos)
    .eq('activo', true)
    .order('nombre')
    .order('sku')
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);

  if (moneda) {
    query = query.eq('moneda', moneda);
  }
  if (qSeguro) {
    query = query.or(`sku.ilike.%${qSeguro}%,nombre.ilike.%${qSeguro}%,tipo.ilike.%${qSeguro}%`);
  }

  const { data: productos, count } = await query;
  const totalProductos = count ?? productos?.length ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(totalProductos / POR_PAGINA));
  const mostrarProductos = !tieneSubcats || !!q || (productos?.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div>
        <BotonVolver href={hrefPadre} />
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 -mt-2">
          <Link href="/cliente/lista" className="hover:text-brand">Lista de Precios</Link>
          {camino.map(c => (
            <span key={c.id} className="flex items-center gap-2">
              <span>/</span>
              <Link href={`/cliente/lista/categoria/${c.id}`} className="hover:text-brand">{c.nombre}</Link>
            </span>
          ))}
          <span>/</span>
          <span className="text-slate-800 font-medium">{cat.nombre}</span>
        </div>
      </div>

      {/* Buscador dentro de esta categoría (incluye sus subcategorías) */}
      <form action={base} className="card flex gap-2 items-center p-2">
        <Search className="text-slate-400 ml-2" size={20} />
        {moneda && <input type="hidden" name="moneda" value={moneda} />}
        <input
          name="q"
          defaultValue={q}
          placeholder={`Buscar en ${cat.nombre} por SKU, nombre o tipo...`}
          className="w-full bg-transparent outline-none text-sm px-2"
        />
        {q && (
          <Link href={`${base}${moneda ? `?moneda=${moneda}` : ''}`} className="text-slate-400 hover:text-slate-700" title="Limpiar búsqueda">
            <X size={18} />
          </Link>
        )}
        <button type="submit" className="btn-primary py-1">Buscar</button>
      </form>

      {subcats && subcats.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Subcategorías</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {subcats.map(sub => {
              const color = sub.color || cat.color || '#1e40af';
              return (
                <Link
                  key={sub.id}
                  href={`/cliente/lista/categoria/${sub.id}${moneda ? `?moneda=${moneda}` : ''}`}
                  className="card hover:shadow-md transition-shadow group flex flex-col overflow-hidden"
                  style={{ borderTop: `4px solid ${color}` }}
                >
                  <div className="h-36 w-full bg-white flex items-center justify-center overflow-hidden">
                    {sub.imagen_url ? (
                      <img src={sub.imagen_url} alt={sub.nombre} className="w-full h-full object-contain group-hover:scale-105 transition-transform" />
                    ) : (
                      <span className="text-3xl bg-slate-100 w-full h-full flex items-center justify-center">📦</span>
                    )}
                  </div>
                  <div className="p-3 text-sm font-medium text-center group-hover:underline">{sub.nombre}</div>
                </Link>
              );
            })}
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
        
      </div>

      {mostrarProductos && (
      <div>
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-semibold">
            {q
              ? `Resultados para "${q}" (${totalProductos})`
              : tieneSubcats ? 'Productos de esta sección' : 'Productos'}
          </h2>
          
          {/* Filtro por Moneda */}
          <div className="flex gap-2 text-xs">
            <Link 
              href={`${base}${qs({})}`} 
              className={`px-2 py-1 rounded-md ${!moneda ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
            >
              Todas
            </Link>
            <Link 
              href={`${base}${qs({ moneda: 'ARS' })}`} 
              className={`px-2 py-1 rounded-md ${moneda === 'ARS' ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
            >
              ARS
            </Link>
            <Link 
              href={`${base}${qs({ moneda: 'USD' })}`} 
              className={`px-2 py-1 rounded-md ${moneda === 'USD' ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
            >
              USD
            </Link>
          </div>
        </div>

        <GrillaProductos productos={productos ?? []} />

        {totalPaginas > 1 && (
          <div className="flex items-center justify-center gap-3 mt-6 text-sm">
            {pagina > 1 ? (
              <Link href={`${base}${qs({ moneda, pagina: String(pagina - 1) })}`} className="px-3 py-1.5 rounded-md bg-white border border-slate-200 hover:border-brand">← Anterior</Link>
            ) : <span className="px-3 py-1.5 text-slate-300">← Anterior</span>}
            <span className="text-slate-500">Página {pagina} de {totalPaginas} · {totalProductos} productos</span>
            {pagina < totalPaginas ? (
              <Link href={`${base}${qs({ moneda, pagina: String(pagina + 1) })}`} className="px-3 py-1.5 rounded-md bg-white border border-slate-200 hover:border-brand">Siguiente →</Link>
            ) : <span className="px-3 py-1.5 text-slate-300">Siguiente →</span>}
          </div>
        )}
      </div>
      )}
    </div>
  );
}