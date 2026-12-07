'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation'; // <-- IMPORTAMOS EL ROUTER

type Producto = {
  id: string;
  sku: string;
  nombre: string;
  precio_neto: number | null;
  tipo: string | null;
  origen: string | null;
  categoria_id: string | null;
  moneda: string;
  iva_pct: number;
};

export default function EditarProducto({ producto }: { producto: Producto }) {
  const supabase = createClient();
  const router = useRouter(); // <-- INICIALIZAMOS EL ROUTER
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState({
    nombre: producto.nombre,
    precio_neto: producto.precio_neto,
    tipo: producto.tipo ?? '',
    origen: producto.origen ?? 'Indistinto',
    iva_pct: producto.iva_pct,
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);

    const { error } = await supabase.from('productos').update({
      nombre: form.nombre,
      precio_neto: form.precio_neto === null || form.precio_neto === undefined ? null : Number(form.precio_neto),
      tipo: form.tipo || null,
      origen: form.origen,
      iva_pct: Number(form.iva_pct),
    }).eq('id', producto.id);

    setGuardando(false);
    if (error) return setError(error.message);
    
    // Éxito:
    setAbierto(false);
    router.refresh(); // Refresca los datos del servidor sin recargar la página
  }

  if (!abierto) {
    return (
      <button onClick={() => setAbierto(true)} className="text-xs text-brand underline">
        Editar
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <form onSubmit={guardar} className="bg-white rounded-lg p-6 w-full max-w-md space-y-4 shadow-xl">
        <div className="flex justify-between items-center border-b pb-2">
          <h3 className="font-semibold text-lg">Editar {producto.sku}</h3>
          <button type="button" onClick={() => setAbierto(false)} className="text-slate-400 hover:text-slate-600 text-xl leading-none">&times;</button>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Nombre</label>
          <input className="input" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} required />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium">Precio de lista ({producto.moneda})</label>
            <input className="input" type="number" step="0.01"
              value={form.precio_neto ?? ''}
              onChange={e => setForm({ ...form, precio_neto: e.target.value === '' ? null : Number(e.target.value) })}
              placeholder="Vacío = Consultar" />
          </div>
          <div>
            <label className="text-sm font-medium">IVA %</label>
            <input className="input" type="number" step="0.01" value={form.iva_pct}
              onChange={e => setForm({ ...form, iva_pct: Number(e.target.value) })} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium">Tipo</label>
            <input className="input" value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} placeholder="Ej: VCD 50" />
          </div>
          <div>
            <label className="text-sm font-medium">Origen</label>
            <select className="input" value={form.origen} onChange={e => setForm({ ...form, origen: e.target.value })}>
              <option value="Nacional">Nacional</option>
              <option value="Importado">Importado</option>
              <option value="Indistinto">Indistinto</option>
            </select>
          </div>
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t">
          <button type="button" onClick={() => setAbierto(false)} className="btn-ghost">Cancelar</button>
          <button type="submit" className="btn-primary" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}