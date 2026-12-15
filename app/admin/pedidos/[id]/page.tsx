import { pctDescuento, fmtPct } from '@/lib/descuento';
import { createClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/utils';
import { notFound } from 'next/navigation';
import { actualizarEstadoPedido } from './actions';
import MarcarCargado from '@/app/distribuidor/cargar/MarcarCargado';
import AvisosDescuento from '@/app/components/AvisosDescuento';
import { avisosDePedido } from '@/lib/avisos-descuento';

export default async function AdminPedidoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  // 1. Consulta directa sin joins complejos que puedan fallar
  const { data: pedido, error } = await supabase
    .from('pedidos')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !pedido) {
    console.error('Error al cargar pedido:', error);
    return notFound();
  }

  // 2. Traemos los datos del cliente y vendedor por separado
  const { data: cliente } = await supabase
    .from('clientes')
    .select('email, telefono, profiles(nombre)')
    .eq('id', pedido.cliente_id)
    .single();

  let vendedorNombre = '—';
  if (pedido.vendedor_id) {
    const { data: vendedor } = await supabase
      .from('vendedores')
      .select('nombre')
      .eq('id', pedido.vendedor_id)
      .single();
    if (vendedor) vendedorNombre = vendedor.nombre;
  }

  // 3. Traemos los items
  const { data: items } = await supabase
    .from('pedido_items')
    .select('*')
    .eq('pedido_id', pedido.id);

  const avisos = pedido.estado === 'pendiente' ? await avisosDePedido(pedido.cliente_id, items ?? []) : [];

  // Normalizamos la moneda una sola vez para que formatMoney reciba el union correcto
  const moneda: "ARS" | "USD" = pedido.moneda === "USD" ? "USD" : "ARS";

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-semibold">Pedido #{pedido.numero}</h1>
          <p className="text-slate-500">{new Date(pedido.created_at).toLocaleString('es-AR')}</p>
        </div>
        <div className="flex gap-2">
          {pedido.estado === 'confirmado_vendedor' && <MarcarCargado pedidoId={pedido.id} />}
          {pedido.estado === 'pendiente' && (
            <>
              <form action={async () => {
                'use server';
                await actualizarEstadoPedido(pedido.id, 'confirmado');
              }}>
                <button className="btn-primary bg-green-600 hover:bg-green-700">Confirmar Pedido</button>
              </form>
              <form action={async () => {
                'use server';
                await actualizarEstadoPedido(pedido.id, 'rechazado');
              }}>
                <button className="btn-ghost text-red-600">Rechazar</button>
              </form>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="card">
          <h3 className="font-semibold mb-2">Cliente</h3>
          <div className="text-sm text-slate-600 space-y-1">
            {pedido.es_eventual && <p><b>{pedido.cliente_eventual_nombre}</b> (cliente eventual{pedido.cliente_eventual_contacto ? ` · ${pedido.cliente_eventual_contacto}` : ''})</p>}
            <p>{(Array.isArray(cliente?.profiles) ? cliente?.profiles[0]?.nombre : (cliente?.profiles as any)?.nombre) || '—'}</p>
            <p>{cliente?.email || '—'}</p>
            <p>{cliente?.telefono || 'Sin teléfono'}</p>
          </div>
        </div>
        <div className="card">
          <h3 className="font-semibold mb-2">Resumen</h3>
          <div className="text-sm text-slate-600 space-y-1">
            <p>Vendedor: <b>{vendedorNombre}</b></p>
            <p>Moneda: <b>{moneda}</b></p>
            <p>Estado: <b className="uppercase">{pedido.estado === 'confirmado_vendedor' ? 'a cargar' : pedido.estado}</b></p>
            {pedido.numero_sistema && <p>N° en el sistema: <b>{pedido.numero_sistema}</b></p>}
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <h3 className="font-semibold mb-3">Ítems del Pedido</h3>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th>SKU</th><th>Producto</th><th className="text-right">Cant.</th><th className="text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {items?.map((item: any) => (
              <tr key={item.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs">{item.sku_snapshot}</td>
                <td>{item.nombre_snapshot}</td>
                <td className="text-right">{item.cantidad}</td>
                <td className="text-right">{formatMoney(item.subtotal_neto_linea, moneda)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <AvisosDescuento lista={avisos} className="mt-3" />
      </div>

      <div className="card">
        <div className="ml-auto w-64 space-y-1 text-sm">
          <div className="flex justify-between text-slate-600"><span>Subtotal Neto</span><span>{formatMoney(pedido.subtotal_neto_bruto, moneda)}</span></div>
          {pedido.descuento_cliente_monto > 0 && (
            <div className="flex justify-between text-green-600"><span>Descuento ({fmtPct(pctDescuento(pedido.descuento_cliente_monto, pedido.subtotal_neto_bruto))}%)</span><span>-{formatMoney(pedido.descuento_cliente_monto, moneda)}</span></div>
          )}
          <div className="flex justify-between text-slate-600"><span>Subtotal con Dto</span><span>{formatMoney(pedido.subtotal_neto_final, moneda)}</span></div>
          <div className="flex justify-between text-slate-600"><span>IVA</span><span>{formatMoney(pedido.iva_monto, moneda)}</span></div>
          <div className="flex justify-between font-bold text-lg pt-2 border-t mt-2"><span>Total</span><span>{formatMoney(pedido.total, moneda)}</span></div>
        </div>
      </div>
    </div>
  );
}