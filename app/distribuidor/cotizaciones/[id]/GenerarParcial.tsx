'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { generarPedidoParcial } from '../actions';

type Item = { id: string; sku: string; nombre: string; cantidad: number; subtotal: number };

// Genera el pedido con todos los ítems de la cotización o solo con algunos.
// Lo que no se selecciona queda en la cotización para pedirlo más adelante.
export default function GenerarParcial({ cotizacionId, items, moneda }: { cotizacionId: string; items: Item[]; moneda: string }) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>(items.map(i => i.id));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const todos = sel.length === items.length;
  const fmt = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(n);

  async function generar() {
    if (sel.length === 0) return setError('Seleccioná al menos un ítem.');
    setLoading(true); setError(null);
    try {
      const nuevoId = await generarPedidoParcial(cotizacionId, sel);
      router.push(`/distribuidor/cotizaciones/${nuevoId}`);
    } catch (e: any) {
      setError(e.message ?? 'No se pudo generar el pedido');
    }
    setLoading(false);
  }

  return (
    <div className="card space-y-2">
      <div className="flex justify-between items-center">
        <p className="text-sm font-medium">Ítems para el pedido</p>
        <button type="button" className="text-xs text-brand underline" onClick={() => setSel(todos ? [] : items.map(i => i.id))}>
          {todos ? 'Deseleccionar todos' : 'Seleccionar todos'}
        </button>
      </div>
      <div className="space-y-1 max-h-72 overflow-auto">
        {items.map(i => (
          <label key={i.id} className="flex items-center gap-2 text-sm p-2 border rounded cursor-pointer hover:bg-slate-50">
            <input type="checkbox" checked={sel.includes(i.id)} onChange={() => setSel(p => p.includes(i.id) ? p.filter(x => x !== i.id) : [...p, i.id])} />
            <span className="font-mono text-[10px] text-slate-500">{i.sku}</span>
            <span className="flex-1">{i.nombre} × {i.cantidad}</span>
            <span className="text-slate-500">{fmt(i.subtotal)}</span>
          </label>
        ))}
      </div>
      {!todos && sel.length > 0 && <p className="text-xs text-slate-500">Los ítems que no marques quedan en la cotización, que sigue confirmada.</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button type="button" onClick={generar} disabled={loading || sel.length === 0} className="btn-primary">
        {loading ? 'Generando...' : todos ? 'Generar Pedido' : `Generar Pedido con ${sel.length} ítem(s)`}
      </button>
    </div>
  );
}
