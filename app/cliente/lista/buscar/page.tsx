import { createClient } from '@/lib/supabase/server';
import GrillaProductos from '../../components/GrillaProductos';
import Link from 'next/link';
import BotonVolver from '../../components/BotonVolver';

export default async function BuscarPage({
  searchParams
}: { searchParams: Promise<{ q?: string; moneda?: string }> }) {
  const supabase = await createClient();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';
  // Se quitan los caracteres que rompen el filtro de PostgREST (coma, paréntesis, comodines)
  const qSeguro = q.replace(/[,()%*\\]/g, ' ').trim();
  const qUrl = encodeURIComponent(q);
  const moneda = sp.moneda || '';

  if (!q) return <p className="text-center py-10 text-slate-500">Ingresá un término de búsqueda.</p>;

  let query = supabase
    .from('productos')
    .select('*')
    .eq('activo', true)
    .or(`sku.ilike.%${qSeguro}%,nombre.ilike.%${qSeguro}%,tipo.ilike.%${qSeguro}%`)
    .order('nombre')
    .limit(100);

  if (moneda) {
    query = query.eq('moneda', moneda);
  }

  const { data: productos } = await query;

  return (
    <div className="space-y-4">
      <BotonVolver />
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-semibold">
          Resultados para "{q}"
        </h1>
        <p className="text-sm text-slate-500">
          {productos?.length ?? 0} productos encontrados.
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
    </div>
  );
}