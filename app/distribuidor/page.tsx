import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import Link from 'next/link';
import SelectorVendedor from './SelectorVendedor';

export default async function DistribuidorPage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return <div className="p-4">No autenticado</div>;

  // Traemos los sub-clientes de este distribuidor
  const { data: clientes } = await admin
    .from('clientes')
    .select('*, profiles(nombre, email)')
    .eq('distribuidor_id', user.id)
    .order('created_at', { ascending: false });

  const { data: vendedores } = await admin
    .from('vendedores')
    .select('id, nombre')
    .eq('distribuidor_id', user.id)
    .eq('activo', true)
    .order('nombre');

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold">Mis Clientes</h1>
          <p className="text-sm text-slate-500">Gestioná los clientes de tu red.</p>
        </div>
        <Link href="/distribuidor/clientes/nuevo" className="btn-primary">+ Nuevo Cliente</Link>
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
                <td>{c.descuento_pct}%</td>
                <td><SelectorVendedor clienteId={c.id} vendedorId={c.vendedor_id} vendedores={vendedores ?? []} /></td>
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