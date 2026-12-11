import { createClient } from '@/lib/supabase/server';
import GrillaProductos from '../../components/GrillaProductos';
import Link from 'next/link';
import BotonVolver from '../../components/BotonVolver';

export default async function BuscarPage({
  searchParams
}: { searchParams: Promise<{ q?: string; moneda?: string; pagina?: string }> }) {
  const supabase = await createClient();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';
  // Se quitan los caracteres que rompen el filtro de PostgREST (coma, paréntesis, comodines)
  const qSeguro = q.replace(/[,()%*\\]/g, ' ').trim();
  const qUrl = encodeURIComponent(q);
  const moneda = sp.moneda || '';
  const POR_PAGINA = 60;
  const pagina = Math.max(1, parseInt(sp.pagina ?? '1', 10) || 1);
  const desde = (pagina - 1) * POR_PAGINA;

  if (!q) return <p className="text-center py-10 text-slate-500">Ingresá un término de búsqueda.</p>;

  let query = supabase
    .from('productos')
    .select('*', { count: 'exact' })
    .eq('activo', true)
    .or(`sku.ilike.%${qSeguro}%,nombre.ilike.%${qSeguro}%,tipo.ilike.%${qSeguro}%`)
    .order('nombre')
    .order('sku')
    .range(desde, desde + POR_PAGINA - 1);

  if (moneda) {
    query = query.eq('moneda', moneda);
  }

  const { data: productos, count } = await query;
  const total = count ?? productos?.length ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const hrefPagina = (n: number) =>
    `/cliente/lista/buscar?q=${qUrl}${moneda ? `&moneda=${moneda}` : ''}${n > 1 ? `&pagina=${n}` : ''}`;

  return (
    <div className="space-y-4">
      <BotonVolver />
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-semibold">
          Resultados para "{q}"
        </h1>
        <p className="text-sm text-slate-500">
          {total} producto{total === 1 ? '' : 's'} encontrado{total === 1 ? '' : 's'}.
          {totalPaginas > 1 && <> Mostrando {desde + 1}–{desde + (productos?.length ?? 0)}.</>}
        </p>
      </div>

      {/* Filtro por Moneda */}
      <div className="flex gap-2 text-sm">
        <Link 
          href={`/cliente/lista/buscar?q=${qUrl}`} 
          className={`px-3 py-1.5 rounded-md ${!moneda ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
        >
          Todas
        </Link>
        <Link 
          href={`/cliente/lista/buscar?q=${qUrl}&moneda=ARS`} 
          className={`px-3 py-1.5 rounded-md ${moneda === 'ARS' ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
        >
          Pesos (ARS)
        </Link>
        <Link 
          href={`/cliente/lista/buscar?q=${qUrl}&moneda=USD`} 
          className={`px-3 py-1.5 rounded-md ${moneda === 'USD' ? 'bg-brand text-white' : 'bg-white border border-slate-200'}`}
        >
          Dólares (USD)
        </Link>
      </div>

      <GrillaProductos productos={productos ?? []} />

      {totalPaginas > 1 && (
        <div className="flex justify-center items-center gap-3 text-sm pt-2">
          {pagina > 1
            ? <Link href={hrefPagina(pagina - 1)} className="px-3 py-1.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50">← Anterior</Link>
            : <span className="px-3 py-1.5 text-slate-300">← Anterior</span>}
          <span className="text-slate-500">Página {pagina} de {totalPaginas}</span>
          {pagina < totalPaginas
            ? <Link href={hrefPagina(pagina + 1)} className="px-3 py-1.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50">Siguiente →</Link>
            : <span className="px-3 py-1.5 text-slate-300">Siguiente →</span>}
        </div>
      )}
    </div>
  );
}