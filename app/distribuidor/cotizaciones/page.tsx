import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatMoney } from '@/lib/utils';
import Link from 'next/link';
import { getActor, clientesGestionados, filtroDocumentosGestionados } from '@/lib/authz';
import { generarPedidoDesdeCotizacion, marcarCumplido } from './actions';
import { redirect } from 'next/navigation';
import FiltrosDocumentos from '@/app/components/FiltrosDocumentos';
import { filtrarDocs, etiquetaEstado, type FiltrosDocs } from '@/lib/filtroDocs';

export default async function DistribuidorCotizacionesPage({ searchParams }: { searchParams: Promise<FiltrosDocs> }) {
  const filtros = await searchParams;
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <div>No auth</div>;

  // Clientes de la red (distribuidor) o los que le corresponden al vendedor
  const actor = await getActor();
  const ids = actor ? (await clientesGestionados(actor)) ?? [] : [];

  const filtro = actor ? await filtroDocumentosGestionados(actor, ids) : null;
  const { data: cotizacionesTodas } = filtro
    ? await admin
        .from('pedidos')
        .select('*, clientes(email, profiles(nombre))')
        .eq('tipo_documento', 'cotizacion')
        .or(filtro)
        .order('created_at', { ascending: false })
    : { data: [] as any[] };

  const { data: pedidosTodos } = filtro
    ? await admin
        .from('pedidos')
        .select('*, clientes(email, profiles(nombre))')
        .eq('tipo_documento', 'pedido')
        .or(filtro)
        .order('created_at', { ascending: false })
        .limit(300)
    : { data: [] as any[] };
  const cotizaciones = filtrarDocs(cotizacionesTodas ?? [], filtros);
  const pedidos = filtrarDocs(pedidosTodos ?? [], filtros);
  const hayFiltros = !!(filtros.q || filtros.estado || filtros.desde || filtros.hasta || filtros.vendedor);
  // Vendedores que figuran en los documentos visibles (el filtro solo aparece si hay más de uno)
  const idsVend = [...new Set([...(cotizacionesTodas ?? []), ...(pedidosTodos ?? [])].map((d: any) => d.vendedor_id).filter(Boolean))] as string[];
  const { data: vendedoresDocs } = idsVend.length > 1
    ? await admin.from('vendedores').select('id, nombre').in('id', idsVend).order('nombre')
    : { data: [] as { id: string; nombre: string }[] };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <h1 className="text-2xl font-semibold">Cotizaciones de mis Clientes</h1>
      <FiltrosDocumentos ruta="/distribuidor/cotizaciones" valores={filtros} vendedores={vendedoresDocs ?? []} />
      
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th>#</th>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Moneda</th>
              <th className="text-right">Total</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cotizaciones?.map(c => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs">#{c.numero}</td>
                <td>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                <td>{c.es_eventual ? <>{c.cliente_eventual_nombre} <span className="text-xs text-slate-400">(eventual)</span></> : (Array.isArray(c.clientes?.profiles) ? c.clientes?.profiles[0]?.nombre : c.clientes?.profiles?.nombre) || c.clientes?.email}</td>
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
                <td className="text-right space-x-2">
                  <Link href={`/distribuidor/cotizaciones/${c.id}`} className="text-brand hover:underline text-xs">
                    Ver
                  </Link>
                  
                  {c.estado === 'confirmada' && (
                    <>
                      <form action={async () => {
                        'use server';
                        const nid = await generarPedidoDesdeCotizacion(c.id);
                        redirect(`/distribuidor/cotizaciones/${nid}`);
                      }}>
                        <button className="text-green-600 hover:underline text-xs">Generar Pedido</button>
                      </form>
                      
                      <form action={async () => {
                        'use server';
                        await marcarCumplido(c.id);
                      }}>
                        <button className="text-blue-600 hover:underline text-xs">Marcar Cumplido</button>
                      </form>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {(!cotizaciones || cotizaciones.length === 0) && (
              <tr><td colSpan={7} className="py-6 text-center text-slate-400">{hayFiltros ? 'No hay cotizaciones que coincidan con el filtro.' : 'No hay cotizaciones.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {(pedidos.length > 0 || (hayFiltros && (pedidosTodos ?? []).length > 0)) && (
        <>
          <h2 className="text-xl font-semibold pt-4">Pedidos de mis clientes</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr><th>#</th><th>Fecha</th><th>Cliente</th><th>Moneda</th><th className="text-right">Total</th><th>Estado</th><th></th></tr>
              </thead>
              <tbody>
                {pedidos.map((c: any) => (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="py-2 font-mono text-xs">#{c.numero}</td>
                    <td>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                    <td>{c.es_eventual ? <>{c.cliente_eventual_nombre} <span className="text-xs text-slate-400">(eventual)</span></> : (Array.isArray(c.clientes?.profiles) ? c.clientes?.profiles[0]?.nombre : c.clientes?.profiles?.nombre) || c.clientes?.email}</td>
                    <td>{c.moneda}</td>
                    <td className="text-right font-medium">{formatMoney(c.total, c.moneda)}</td>
                    <td className="text-xs uppercase">{etiquetaEstado(c.estado)}</td>
                    <td className="text-right">
                      <Link href={`/distribuidor/cotizaciones/${c.id}`} className="text-brand hover:underline text-xs">Ver</Link>
                    </td>
                  </tr>
                ))}
                {pedidos.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-400">No hay pedidos que coincidan con el filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}