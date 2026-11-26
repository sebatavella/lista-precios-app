'use client';
import { useState } from 'react';
import { formatMoney } from '@/lib/utils';
import { convertirEnPedido } from './actions';

export default function ItemsSelector({ 
  items, 
  moneda, 
  cotizacionId 
}: { 
  items: any[], 
  moneda: "ARS" | "USD", 
  cotizacionId: string 
}) {
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  function toggle(id: string) {
    setSeleccionados(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }

  function toggleTodos() {
    if (seleccionados.length === items.length) {
      setSeleccionados([]);
    } else {
      setSeleccionados(items.map(i => i.id));
    }
  }

  async function handleConvertir() {
    if (seleccionados.length === 0) return;
    setLoading(true);
    await convertirEnPedido(cotizacionId, seleccionados);
  }

  return (
    <div className="card overflow-x-auto">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold">Ítems de la Cotización</h3>
        <button onClick={toggleTodos} className="text-xs text-brand underline">
          {seleccionados.length === items.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
        </button>
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500">
          <tr>
            <th className="w-8"></th>
            <th>SKU</th>
            <th>Producto</th>
            <th className="text-right">Cant.</th>
            <th className="text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item: any) => (
            <tr key={item.id} className="border-t border-slate-100 hover:bg-slate-50">
              <td className="py-2">
                <input 
                  type="checkbox" 
                  checked={seleccionados.includes(item.id)}
                  onChange={() => toggle(item.id)}
                />
              </td>
              <td className="py-2 font-mono text-xs">{item.sku_snapshot}</td>
              <td>{item.nombre_snapshot}</td>
              <td className="text-right">{item.cantidad}</td>
              <td className="text-right">{formatMoney(item.subtotal_neto_linea, moneda)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      
      <div className="mt-4 pt-4 border-t flex justify-between items-center">
        <div className="text-sm text-slate-500">
          {seleccionados.length} de {items.length} ítems seleccionados
        </div>
        <button 
          onClick={handleConvertir}
          disabled={seleccionados.length === 0 || loading}
          className="btn-primary bg-green-600 hover:bg-green-700 disabled:opacity-50"
        >
          {loading ? 'Convirtiendo...' : 'Convertir Seleccionados en Pedido'}
        </button>
      </div>
    </div>
  );
}