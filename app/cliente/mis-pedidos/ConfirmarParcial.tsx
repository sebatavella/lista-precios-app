'use client';
import { useState } from 'react';
import { confirmarCotizacionParcial } from './actions';

export default function ConfirmarParcial({ 
  cotizacionId, items, moneda 
}: { 
  cotizacionId: string; items: any[]; moneda: string 
}) {
  const [seleccionados, setSeleccionados] = useState<string[]>(items.map(i => i.id));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function handleConfirmar() {
    if (seleccionados.length === 0) return setError('Seleccioná al menos un ítem.');
    setLoading(true); setError(null);
    try {
      await confirmarCotizacionParcial(cotizacionId, seleccionados);
    } catch (e: any) {
      setError(e.message);
    }
    setLoading(false);
  }

  return (
    <div className="space-y-3 mt-4 pt-4 border-t">
      <div className="flex justify-between items-center">
        <p className="text-sm font-medium text-slate-700">Seleccioná los ítems a confirmar:</p>
        <button onClick={toggleTodos} className="text-xs text-brand underline">
          {seleccionados.length === items.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
        </button>
      </div>
      
      <div className="space-y-1 max-h-60 overflow-auto">
        {items.map(item => (
          <label key={item.id} className="flex items-center gap-2 text-sm p-2 border rounded cursor-pointer hover:bg-slate-50">
            <input 
              type="checkbox" 
              checked={seleccionados.includes(item.id)} 
              onChange={() => toggle(item.id)} 
            />
            <span className="flex-1 font-mono text-[10px] text-slate-500">{item.sku_snapshot}</span>
            <span className="flex-[2]">{item.nombre_snapshot}</span>
            <span className="text-slate-500">{new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(item.subtotal_neto_linea)}</span>
          </label>
        ))}
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <button 
        onClick={handleConfirmar} 
        disabled={loading || seleccionados.length === 0} 
        className="btn-primary bg-green-600 hover:bg-green-700 w-full"
      >
        {loading ? 'Confirmando...' : `Confirmar ${seleccionados.length} ítem(s)`}
      </button>
    </div>
  );
}