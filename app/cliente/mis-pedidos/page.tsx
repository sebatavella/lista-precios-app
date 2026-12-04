import { createClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/utils';
import BotonRepetir from './BotonRepetir';
import ConfirmarParcial from './ConfirmarParcial';
import BotonPdf from './BotonPdf';
import AvisosDescuento from '@/app/components/AvisosDescuento';
import { avisosDePedido, type Aviso } from '@/lib/avisos-descuento';

export default async function MisPedidosPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return <div className="text-center py-10">Debes iniciar sesión para ver tus pedidos.</div>;
  }

  const { data: pedidos, error } = await supabase
    .from('pedidos')
    .select('*')
    .eq('cliente_id', user.id)
    .eq('es_eventual', false)
    .order('created_at', { ascending: false });

  if (error) {
    return <div className="text-red-500">Error al cargar pedidos: {error.message}</div>;
  }

  let itemsPorPedido: Record<string, any[]> = {};
  if (pedidos && pedidos.length > 0) {
    const pedidoIds = pedidos.map(p => p.id);
    const { data: items } = await supabase
      .from('pedido_items')
      .select('*')
      .in('pedido_id', pedidoIds);

    if (items) {
      items.forEach(item => {
        if (!itemsPorPedido[item.pedido_id]) itemsPorPedido[item.pedido_id] = [];
        itemsPorPedido[item.pedido_id].push(item);
      });
    }
  }

  // Avisos de próximo escalón para lo que todavía está abierto (pendiente o borrador)
  const avisosPorPedido: Record<string, Aviso[]> = {};
  await Promise.all((pedidos ?? [])
    .filter(p => p.estado === 'pendiente' || p.estado === 'borrador')
    .map(async p => { avisosPorPedido[p.id] = await avisosDePedido(user.id, itemsPorPedido[p.id] ?? []); }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-semibold">Mis Pedidos y Cotizaciones</h1>

      {(!pedidos || pedidos.length === 0) ? (
        <div className="card text-center py-8 text-slate-500">
          Aún no realizaste ningún pedido.
        </div>
      ) : (
        <div className="space-y-4">
          {pedidos.map(p => {
            const items = itemsPorPedido[p.id] || [];
            const esCotizacion = p.tipo_documento === 'cotizacion';
            const esBorrador = p.estado === 'borrador';
            const esConfirmada = p.estado === 'confirmada';

            return (
              <div key={p.id} className={`card ${esCotizacion ? 'border-l-4 border-amber-400' : ''}`}>
                <div className="flex justify-between items-start border-b pb-3 mb-3">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      {esCotizacion ? 'Cotización' : 'Pedido'} #{p.numero}
                      {p.version_lista && <span className="text-[10px] font-normal text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">Rev. {p.version_lista}</span>}
                    </div>
                    <div className="text-sm text-slate-500">
                      {new Date(p.created_at).toLocaleDateString('es-AR')} — {p.moneda}
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end gap-2">
                    <div>
                      <div className="font-semibold">{formatMoney(p.total, p.moneda)}</div>
                      <div className={`text-xs font-medium uppercase mt-1 ${
                        p.estado === 'pendiente' ? 'text-amber-600' :
                        p.estado === 'confirmado' ? 'text-green-600' :
                        p.estado === 'borrador' ? 'text-slate-500' :
                        p.estado === 'confirmada' ? 'text-green-700' :
                        p.estado === 'cumplido' ? 'text-blue-600' :
                        'text-red-600'
                      }`}>
                        {p.estado}
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
                      <BotonPdf pedidoId={p.id} />
                      {!esCotizacion && items.length > 0 && <BotonRepetir items={items} />}
                      
                      {esCotizacion && esBorrador && (
                        <ConfirmarParcial 
                          cotizacionId={p.id} 
                          items={items} 
                          moneda={p.moneda} 
                        />
                      )}

                      {esCotizacion && esConfirmada && (
                        <span className="text-xs font-medium text-green-700 bg-green-50 px-3 py-1.5 rounded border border-green-200">
                          ✅ Confirmada (esperando pedido)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="space-y-1 text-sm text-slate-600">
                  {items.length > 0 ? items.map((item: any) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        <span className="font-mono text-[10px] text-slate-500 mr-2">{item.sku_snapshot}</span>
                        {item.cantidad} x {item.nombre_snapshot}
                      </span>
                      <span>{formatMoney(item.subtotal_neto_linea, p.moneda)}</span>
                    </div>
                  )) : (
                    <p className="text-slate-400 text-xs italic">No se encontraron los items.</p>
                  )}
                </div>
                
                <AvisosDescuento lista={avisosPorPedido[p.id]} className="mt-3" />

                <div className="mt-3 pt-3 border-t text-xs text-slate-400">
                  {esCotizacion 
                    ? 'Esta cotización no constituye un pedido en firme. Sujeta a confirmación de stock.' 
                    : 'Pedido sujeto a confirmación de stock.'}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}