'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Categoria = { id: string; nombre: string };

type Regla = {
  id: string;
  nombre: string;
  categoria_raiz_id: string;
  origen: 'Nacional' | 'Importado' | 'Indistinto';
  cantidad_minima: number;
  descuento_pct: number;
  categorias: { nombre: string } | null;
};

export default function ReglasManager({ 
  reglasIniciales, 
  categorias 
}: { 
  reglasIniciales: Regla[]; 
  categorias: Categoria[] 
}) {
  const supabase = createClient();
  const [reglas, setReglas] = useState<Regla[]>(reglasIniciales);
  const [nueva, setNueva] = useState({
    nombre: '',
    categoria_raiz_id: '', 
    origen: 'Nacional', 
    cantidad_minima: 10, 
    descuento_pct: 5
  });
  const [error, setError] = useState<string | null>(null);

  async function refrescar() {
    const { data } = await supabase.from('reglas_descuento')
      .select('*, categorias(nombre)')
      .order('categoria_raiz_id')
      .order('origen')
      .order('cantidad_minima');
    setReglas((data ?? []) as Regla[]);
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const { error } = await supabase.from('reglas_descuento').insert(nueva);
    if (error) return setError(error.message);
    setNueva({ nombre: '', categoria_raiz_id: '', origen: 'Nacional', cantidad_minima: 10, descuento_pct: 5 });
    await refrescar();
  }

  async function borrar(id: string) {
    if (!confirm('¿Borrar regla?')) return;
    await supabase.from('reglas_descuento').delete().eq('id', id);
    await refrescar();
  }

  // Agrupamos las reglas por categoría para mostrarlas ordenadas
  const reglasAgrupadas = reglas.reduce((acc, regla) => {
    const catNombre = regla.categorias?.nombre || 'Sin categoría';
    if (!acc[catNombre]) acc[catNombre] = [];
    acc[catNombre].push(regla);
    return acc;
  }, {} as Record<string, Regla[]>);

  return (
    <>
      <form onSubmit={crear} className="card grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="text-sm">Nombre de la regla</label>
          <input className="input" placeholder="Ej: Válvulas Nac 15+" value={nueva.nombre} 
            onChange={e => setNueva({ ...nueva, nombre: e.target.value })} required />
        </div>
        <div className="md:col-span-2">
          <label className="text-sm">Categoría Principal</label>
          <select className="input" value={nueva.categoria_raiz_id} 
            onChange={e => setNueva({ ...nueva, categoria_raiz_id: e.target.value })} required>
            <option value="">— Seleccionar —</option>
            {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm">Origen</label>
          <select className="input" value={nueva.origen} 
            onChange={e => setNueva({ ...nueva, origen: e.target.value })}>
            <option value="Nacional">Nacional</option>
            <option value="Importado">Importado</option>
            <option value="Indistinto">Indistinto</option>
          </select>
        </div>
        <div>
          <label className="text-sm">Cant. Mínima</label>
          <input className="input" type="number" value={nueva.cantidad_minima}
            onChange={e => setNueva({ ...nueva, cantidad_minima: Number(e.target.value) })} required />
        </div>
        <div>
          <label className="text-sm">% Descuento</label>
          <input className="input" type="number" value={nueva.descuento_pct}
            onChange={e => setNueva({ ...nueva, descuento_pct: Number(e.target.value) })} required />
        </div>
        <div className="md:col-span-6 flex justify-end">
          <button className="btn-primary">Crear Regla</button>
        </div>
      </form>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="space-y-4">
        {Object.entries(reglasAgrupadas).map(([categoria, listaReglas]) => (
          <div key={categoria} className="card">
            <h3 className="font-semibold text-brand mb-2">{categoria}</h3>
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th>Nombre</th><th>Origen</th><th>Cant. Mín.</th><th>% Dto</th><th></th>
                </tr>
              </thead>
              <tbody>
                {listaReglas.map((r: Regla) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-2">{r.nombre}</td>
                    <td>{r.origen}</td>
                    <td>{r.cantidad_minima}</td>
                    <td className="font-medium text-green-700">{r.descuento_pct}%</td>
                    <td className="text-right">
                      <button className="text-xs text-red-600 underline" onClick={() => borrar(r.id)}>borrar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {reglas.length === 0 && (
          <div className="card text-center py-6 text-slate-400">No hay reglas cargadas.</div>
        )}
      </div>
    </>
  );
}