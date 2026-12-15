import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esCargadorDePedidos } from '@/lib/authz';
import { formatMoney } from '@/lib/utils';
import MarcarCargado from './MarcarCargado';

// Bandeja del backoffice: pedidos que confirmaron los vendedores y faltan cargar en el sistema
export default async function PedidosACargarPage() {
  const actor = await getActor();
  if (!actor || !(await esCargadorDePedidos(actor))) redirect('/distribuidor');
  const admin = createAdminClient();

  const sel = '*, clientes(email, profiles(nombre))';
  // Los derivados a mí y los que no tienen backoffice asignado
  const { data: pendientes } = await admin.from('pedidos').select(sel)
    .eq('tipo_documento', 'pedido').eq('estado', 'confirmado_vendedor')
    .or(`derivado_a.eq.${actor.user.id},derivado_a.is.null`)
    .order('confirmado_vendedor_at', { ascending: true });
  const { data: cargados } = await admin.from('pedidos').select(sel)
    .eq('tipo_documento', 'pedido').eq('estado', 'cargado').eq('cargado_por', actor.user.id)
    .order('cargado_at', { ascending: false }).limit(15);

  const nombre = (p: any) => {
    if (p.es_eventual) return <>{p.cliente_eventual_nombre} <span className="text-xs text-slate-400">(eventual)</span></>;
    const c = Array.isArray(p.clientes) ? p.clientes[0] : p.clientes;
    const pr = Array.isArray(c?.profiles) ? c.profiles[0] : c?.profiles;
    return pr?.nombre || c?.email || '—';
  };
  const hace = (iso: string | null) => {
    if (!iso) return '—';
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <h1 className="text-2xl font-semibold">Pedidos a cargar</h1>
      <p className="text-sm text-slate-500">Pedidos confirmados por los vendedores. Cargalos en el sistema y anotá el número con el que quedaron.</p>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th className="py-2">#</th><th>Cliente</th><th>Moneda</th><th className="text-right">Total</th><th>Espera</th><th></th><th></th></tr>
          </thead>
          <tbody>
            {(pendientes ?? []).map((p: any) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs">#{p.numero}</td>
                <td>{nombre(p)}</td>
                <td>{p.moneda}</td>
                <td className="text-right font-medium">{formatMoney(p.total, p.moneda)}</td>
                <td className="text-slate-500">{hace(p.confirmado_vendedor_at)}</td>
                <td><Link href={`/distribuidor/cotizaciones/${p.id}`} className="text-brand hover:underline text-xs">Ver / PDF</Link></td>
                <td className="text-right"><MarcarCargado pedidoId={p.id} /></td>
              </tr>
            ))}
            {(!pendientes || pendientes.length === 0) && (
              <tr><td colSpan={7} className="py-6 text-center text-slate-400">No hay pedidos pendientes de carga.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {cargados && cargados.length > 0 && (
        <>
          <h2 className="text-lg font-semibold pt-2">Cargados por mí (últimos 15)</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500"><tr><th className="py-2">#</th><th>Cliente</th><th className="text-right">Total</th><th>N° sistema</th><th>Fecha</th></tr></thead>
              <tbody>
                {cargados.map((p: any) => (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="py-2 font-mono text-xs">#{p.numero}</td>
                    <td>{nombre(p)}</td>
                    <td className="text-right">{formatMoney(p.total, p.moneda)}</td>
                    <td className="font-mono text-xs">{p.numero_sistema}</td>
                    <td className="text-slate-500">{p.cargado_at ? new Date(p.cargado_at).toLocaleDateString('es-AR') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
