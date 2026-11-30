import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function dinero(monto: number, moneda: string) {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(monto);
  } catch {
    return `${moneda} ${monto}`;
  }
}

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
}

function Tarjeta({ titulo, valor, href, alerta }: {
  titulo: string; valor: number; href: string; alerta?: boolean;
}) {
  const resaltar = alerta && valor > 0;
  return (
    <Link href={href}
          className={`card block transition-colors hover:bg-slate-50 ${resaltar ? 'border-amber-300 bg-amber-50 hover:bg-amber-50' : ''}`}>
      <div className="text-xs font-medium text-slate-500">{titulo}</div>
      <div className={`text-3xl font-semibold mt-1 ${resaltar ? 'text-amber-700' : 'text-slate-800'}`}>{valor}</div>
    </Link>
  );
}

export default async function AdminHome() {
  const supabase = await createClient();

  const [pedidosPend, usuariosPend, cotizAbiertas, sinPrecio, version, ultimosRes] = await Promise.all([
    supabase.from('pedidos').select('*', { count: 'exact', head: true })
      .eq('estado', 'pendiente').eq('tipo_documento', 'pedido'),
    supabase.from('clientes').select('*', { count: 'exact', head: true }).eq('activo', false),
    supabase.from('pedidos').select('*', { count: 'exact', head: true })
      .eq('tipo_documento', 'cotizacion').eq('estado', 'borrador'),
    supabase.from('productos').select('*', { count: 'exact', head: true })
      .eq('activo', true).is('precio_neto', null),
    supabase.from('versiones_lista').select('version, created_at')
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('pedidos')
      .select('id, numero, created_at, cliente_id, estado, moneda, total, tipo_documento')
      .order('created_at', { ascending: false }).limit(8),
  ]);

  const ultimos = ultimosRes.data ?? [];
  const ids = Array.from(new Set(ultimos.map((p: any) => p.cliente_id)));
  const clientes = ids.length
    ? (await supabase.from('clientes').select('id, email').in('id', ids)).data ?? []
    : [];
  const emailPorId = new Map(clientes.map((c: any) => [c.id, c.email]));

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold">Inicio</h1>
        {version.data && (
          <p className="text-sm text-slate-500 mt-1">
            Versión de lista vigente: <b>{version.data.version}</b>
            {version.data.created_at && <> · {fecha(version.data.created_at)}</>}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tarjeta titulo="Pedidos pendientes" valor={pedidosPend.count ?? 0} href="/admin/pedidos" alerta />
        <Tarjeta titulo="Usuarios por aprobar" valor={usuariosPend.count ?? 0} href="/admin/clientes" alerta />
        <Tarjeta titulo="Cotizaciones abiertas" valor={cotizAbiertas.count ?? 0} href="/admin/cotizaciones" />
        <Tarjeta titulo="Productos sin precio" valor={sinPrecio.count ?? 0} href="/admin/productos" />
      </div>

      <div className="card overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Últimos movimientos</h2>
          <Link href="/admin/pedidos" className="text-sm text-blue-700 hover:underline">Ver pedidos</Link>
        </div>
        {ultimos.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay pedidos.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th>#</th>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {ultimos.map((p: any) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="py-2 font-mono text-xs">#{p.numero}</td>
                  <td>{fecha(p.created_at)}</td>
                  <td>{p.tipo_documento === 'cotizacion' ? 'Cotización' : 'Pedido'}</td>
                  <td className="font-mono text-xs">{emailPorId.get(p.cliente_id) ?? '—'}</td>
                  <td className="capitalize">{p.estado}</td>
                  <td className="text-right">{dinero(Number(p.total), p.moneda)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
