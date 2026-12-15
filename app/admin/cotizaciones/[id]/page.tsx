import { pctDescuento, fmtPct } from '@/lib/descuento';
import BotonPdf from './BotonPdf';
import { createClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/utils';
import { notFound } from 'next/navigation';
import ItemsSelector from './ItemsSelector';
import AvisosDescuento from '@/app/components/AvisosDescuento';
import { avisosDePedido } from '@/lib/avisos-descuento';

export default async function AdminCotizacionDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  
  const { data: cotizacion } = await supabase
    .from('pedidos')
    .select(`*, clientes(email, telefono, profiles(nombre)), pedido_items(*), vendedores(nombre)`)
    .eq('id', id)
    .eq('tipo_documento', 'cotizacion')
    .single();

  if (!cotizacion) return notFound();

  const avisos = cotizacion.estado === 'borrador'
    ? await avisosDePedido(cotizacion.cliente_id, cotizacion.pedido_items ?? []) : [];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-semibold">Cotización #{cotizacion.numero}</h1>
          <p className="text-slate-500">{new Date(cotizacion.created_at).toLocaleString('es-AR')}</p>
        </div>
        <div className="flex gap-2">
          <BotonPdf pedidoId={cotizacion.id} />
        </div>
      </div>

      {/* Datos del cliente y resumen */}
      <div className="grid grid-cols-2 gap-4">
        <div className="card">
          <h3 className="font-semibold mb-2">Cliente</h3>
          <div className="text-sm text-slate-600 space-y-1">
            <p>{cotizacion.clientes?.profiles?.nombre}</p>
            <p>{cotizacion.clientes?.email}</p>
            <p>{cotizacion.clientes?.telefono || 'Sin teléfono'}</p>
          </div>
        </div>
        <div className="card">
          <h3 className="font-semibold mb-2">Resumen</h3>
          <div className="text-sm text-slate-600 space-y-1">
            <p>Vendedor: <b>{cotizacion.vendedores?.nombre || '—'}</b></p>
            <p>Moneda: <b>{cotizacion.moneda}</b></p>
            <p>Estado: <b className="uppercase">{cotizacion.estado}</b></p>
          </div>
        </div>
      </div>

      {/* Componente de selección de ítems */}
      {cotizacion.estado === 'cumplido' ? (
        <div className="card text-sm text-slate-600">
          Esta cotización ya fue convertida en pedido. Los ítems se pueden consultar en la lista de abajo.
          <ul className="mt-2 list-disc ml-5">
            {cotizacion.pedido_items.map((i: any) => (
              <li key={i.id}>{i.sku_snapshot} — {i.nombre_snapshot} × {i.cantidad}</li>
            ))}
          </ul>
        </div>
      ) : (
        <ItemsSelector 
          items={cotizacion.pedido_items} 
          moneda={cotizacion.moneda} 
          cotizacionId={cotizacion.id} 
        />
      )}

      <AvisosDescuento lista={avisos} />

      {/* Totales de la cotización original */}
      <div className="card">
        <div className="ml-auto w-64 space-y-1 text-sm">
          <div className="flex justify-between text-slate-600"><span>Subtotal Neto</span><span>{formatMoney(cotizacion.subtotal_neto_bruto, cotizacion.moneda)}</span></div>
          {cotizacion.descuento_cliente_monto > 0 && (
            <div className="flex justify-between text-green-600"><span>Descuento ({fmtPct(pctDescuento(cotizacion.descuento_cliente_monto, cotizacion.subtotal_neto_bruto))}%)</span><span>-{formatMoney(cotizacion.descuento_cliente_monto, cotizacion.moneda)}</span></div>
          )}
          <div className="flex justify-between text-slate-600"><span>Subtotal con Dto</span><span>{formatMoney(cotizacion.subtotal_neto_final, cotizacion.moneda)}</span></div>
          <div className="flex justify-between text-slate-600"><span>IVA</span><span>{formatMoney(cotizacion.iva_monto, cotizacion.moneda)}</span></div>
          <div className="flex justify-between font-bold text-lg pt-2 border-t mt-2"><span>Total</span><span>{formatMoney(cotizacion.total, cotizacion.moneda)}</span></div>
        </div>
      </div>
    </div>
  );
}