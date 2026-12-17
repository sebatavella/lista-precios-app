import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import Link from 'next/link';
import SelectorVendedor from './SelectorVendedor';
import DescuentoEditable from './DescuentoEditable';
import { getActor, clientesGestionados, distribuidorEfectivoId, alcanceVendedor } from '@/lib/authz';

export default async function DistribuidorPage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return <div className="p-4">No autenticado</div>;

  const actor = await getActor();
  const distId = actor ? await distribuidorEfectivoId(actor) : null;
  // Un vendedor designado administrador adicional también invita clientes y les asigna vendedor
  const esVendedor = actor?.rol === 'vendedor' && !distId;
  // Los vendedores de Hydrom (y el backoffice) también invitan clientes
  const alcActor = actor && actor.rol === 'vendedor' ? await alcanceVendedor(actor) : null;
  const esVendedorHydrom = !!alcActor && alcActor.distribuidorId === null;

  // Clientes de la red (distribuidor) o los que le corresponden al vendedor
  const ids = actor ? (await clientesGestionados(actor)) ?? [] : [];
  const { data: clientes } = ids.length === 0 ? { data: [] as any[] } : await admin
    .from('clientes')
    .select('*, profiles(nombre)')
    .in('id', ids)
    .order('created_at', { ascending: false });

  const { data: vendedores } = await admin
    .from('vendedores')
    .select('id, nombre')
    .eq('distribuidor_id', distId ?? user.id)
    .eq('activo', true)
    .order('nombre');

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold">Mis Clientes</h1>
          <p className="text-sm text-slate-500">{esVendedor ? 'Clientes que tenés asignados.' : 'Gestioná los clientes de tu red.'}</p>
        </div>
        {(!esVendedor || esVendedorHydrom) && <Link href="/distribuidor/clientes/nuevo" className="btn-primary">+ Nuevo Cliente</Link>}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th>Email</th>
              <th>Nombre</th>
              <th>Descuento</th>
              <th>Vendedor</th>
              <th>Activo</th>
            </tr>
          </thead>
          <tbody>
            {clientes?.map(c => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs">{c.email}</td>
                <td>{c.profiles?.nombre || '—'}</td>
                <td>
                  {esVendedor || Number(c.descuento2_pct ?? 0) > 0 || Number(c.descuento3_pct ?? 0) > 0
                    ? <span title={esVendedor ? '' : 'Descuento combinado definido por Hydrom'}>{Number(Number(c.descuento_total_pct ?? c.descuento_pct).toFixed(2))}%</span>
                    : <DescuentoEditable clienteId={c.id} descuento={Number(c.descuento_pct ?? 0)} />}
                </td>
                <td>{esVendedor ? '—' : <SelectorVendedor clienteId={c.id} vendedorId={c.vendedor_id} vendedores={vendedores ?? []} />}</td>
                <td>
                  {c.activo ? <span className="text-green-600">Sí</span> : <span className="text-red-600">No</span>}
                </td>
              </tr>
            ))}
            {(!clientes || clientes.length === 0) && (
              <tr><td colSpan={5} className="py-6 text-center text-slate-400">No tenés clientes asignados todavía.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}