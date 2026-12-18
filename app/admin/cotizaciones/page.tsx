import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatMoney } from '@/lib/utils';
import Link from 'next/link';
import FiltrosDocumentos from '@/app/components/FiltrosDocumentos';
import { filtrarDocs, nombreDoc, etiquetaEstado, type FiltrosDocs } from '@/lib/filtroDocs';

export default async function AdminCotizacionesPage({ searchParams }: { searchParams: Promise<FiltrosDocs> }) {
  const filtros = await searchParams;
  const supabase = await createClient();
  const admin = createAdminClient();
  
  // 1. Ejecutamos la limpieza de caducadas
  await supabase.rpc('marcar_cotizaciones_vencidas');

  // 2. Obtenemos los IDs de los clientes directos (sin distribuidor)
  const { data: clientesDirectos } = await admin
    .from('clientes')
    .select('id')
    .is('distribuidor_id', null);

  const idsDirectos = clientesDirectos?.map(c => c.id) || [];

  // 3. Buscamos solo las cotizaciones de esos clientes
  const { data: cotizacionesTodas } = await admin
    .from('pedidos')
    .select('*, clientes(email, profiles(nombre)), vendedores(nombre)')
    .eq('tipo_documento', 'cotizacion')
    .in('cliente_id', idsDirectos)
    .or('es_eventual.eq.false,eventual_distribuidor_id.is.null')
    .order('created_at', { ascending: false });
  const cotizaciones = filtrarDocs(cotizacionesTodas ?? [], filtros);
  const { data: vendedoresLista } = await admin.from('vendedores').select('id, nombre').is('distribuidor_id', null).order('nombre');

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">Cotizaciones Directas (Hydrom)</h1>
        {/* <Link href="/admin/cotizaciones/nueva" className="btn-primary">+ Nueva Cotización</Link> */}
      </div>
      <p className="text-sm text-slate-500">Presupuestos generados para clientes directos.</p>

      <FiltrosDocumentos ruta="/admin/cotizaciones" valores={filtros} vendedores={vendedoresLista ?? []} />

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="py-2">#</th>
              <th>Fecha</th>
              <th>Vencimiento</th>
              <th>Cliente</th>
              <th>Moneda</th>
              <th className="text-right">Total</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {cotizaciones?.map(c => (
              <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="py-2 font-mono text-xs">#{c.numero}</td>
                <td>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                <td className="text-xs text-slate-500">
                  {c.fecha_vencimiento ? new Date(c.fecha_vencimiento).toLocaleDateString('es-AR') : '—'}
                </td>
                <td>{nombreDoc(c)}{c.es_eventual && <span className="text-xs text-slate-400"> (eventual)</span>}</td>
                <td>{c.moneda}</td>
                <td className="text-right font-medium">{formatMoney(c.total, c.moneda)}</td>
                <td>
                  <span className={`text-xs font-medium uppercase ${
                    c.estado === 'borrador' ? 'text-amber-600' :
                    c.estado === 'confirmada' ? 'text-green-600' :
                    c.estado === 'cumplido' ? 'text-blue-600' : 'text-red-500'
                  }`}>
                    {etiquetaEstado(c.estado)}
                  </span>
                </td>
                <td className="text-right">
                  <Link href={`/admin/cotizaciones/${c.id}`} className="text-brand hover:underline text-xs">
                    Ver detalle
                  </Link>
                </td>
              </tr>
            ))}
            {(!cotizaciones || cotizaciones.length === 0) && (
              <tr><td colSpan={8} className="py-8 text-center text-slate-400">No hay cotizaciones.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}