'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type Categoria = { id: string; nombre: string; parent_id: string | null };
type Regla = { id: string; nombre: string; grupo_id: string | null; origen: string; cantidad_minima: number; descuento_pct: number };
type Grupo = { id: string; nombre: string; activo: boolean; grupo_categorias: { categoria_id: string }[] };
type Escalon = { id?: string; origen: string; cantidad_minima: number; descuento_pct: number };
type Form = { id?: string; nombre: string; activo: boolean; categorias: string[]; escalones: Escalon[] };

const FORM_VACIO: Form = {
  nombre: '', activo: true, categorias: [],
  escalones: [{ origen: 'Nacional', cantidad_minima: 10, descuento_pct: 10 }],
};

export default function ReglasManager({
  categorias, grupos, reglas,
}: { categorias: Categoria[]; grupos: Grupo[]; reglas: Regla[] }) {
  const router = useRouter();
  const supabase = createClient();
  const [form, setForm] = useState<Form | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Etiqueta "Raíz / Subcategoría" para cada categoría
  const etiquetas = useMemo(() => {
    const porId = new Map(categorias.map(c => [c.id, c]));
    const m = new Map<string, string>();
    for (const c of categorias) {
      const partes: string[] = [];
      let x: Categoria | undefined = c;
      while (x) { partes.unshift(x.nombre.trim()); x = x.parent_id ? porId.get(x.parent_id) : undefined; }
      m.set(c.id, partes.join(' / '));
    }
    return m;
  }, [categorias]);

  const listaCategorias = useMemo(
    () => categorias.map(c => ({ id: c.id, etiqueta: etiquetas.get(c.id) ?? c.nombre }))
      .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es')),
    [categorias, etiquetas],
  );

  const escalonesDe = (gid: string) => reglas.filter(r => r.grupo_id === gid)
    .sort((a, b) => a.origen.localeCompare(b.origen) || a.cantidad_minima - b.cantidad_minima);
  const sinGrupo = reglas.filter(r => !r.grupo_id);

  function editar(g: Grupo) {
    setError(null); setBusqueda('');
    setForm({
      id: g.id, nombre: g.nombre, activo: g.activo,
      categorias: g.grupo_categorias.map(x => x.categoria_id),
      escalones: escalonesDe(g.id).map(r => ({ id: r.id, origen: r.origen, cantidad_minima: Number(r.cantidad_minima), descuento_pct: Number(r.descuento_pct) })),
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); if (!form) return;
    setError(null); setGuardando(true);
    const res = await fetch('/api/grupos-descuento', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const j = await res.json().catch(() => ({}));
    setGuardando(false);
    if (!res.ok) return setError(j.error ?? 'No se pudo guardar');
    setForm(null); router.refresh();
  }

  async function borrarGrupo(g: Grupo) {
    if (!confirm(`¿Borrar el grupo "${g.nombre}" con todos sus escalones? Los clientes que lo tenían lo pierden.`)) return;
    const res = await fetch('/api/grupos-descuento', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: g.id }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return alert(j.error ?? 'No se pudo borrar');
    router.refresh();
  }

  async function borrarSueltas(id: string) {
    if (!confirm('¿Borrar esta regla antigua?')) return;
    await supabase.from('cliente_reglas').delete().eq('regla_id', id);
    const { error } = await supabase.from('reglas_descuento').delete().eq('id', id);
    if (error) return alert(error.message);
    router.refresh();
  }

  const setEsc = (i: number, p: Partial<Escalon>) =>
    setForm(f => f && ({ ...f, escalones: f.escalones.map((x, k) => k === i ? { ...x, ...p } : x) }));
  const toggleCat = (id: string) =>
    setForm(f => f && ({ ...f, categorias: f.categorias.includes(id) ? f.categorias.filter(x => x !== id) : [...f.categorias, id] }));

  const visibles = listaCategorias.filter(c => c.etiqueta.toLowerCase().includes(busqueda.toLowerCase()));

  return (
    <>
      {!form && (
        <button className="btn-primary" onClick={() => { setError(null); setBusqueda(''); setForm({ ...FORM_VACIO }); }}>
          + Nuevo grupo
        </button>
      )}

      {form && (
        <form onSubmit={guardar} className="card space-y-4">
          <h3 className="font-semibold">{form.id ? 'Editar grupo' : 'Nuevo grupo'}</h3>
          <div className="grid md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="text-sm">Nombre del grupo</label>
              <input className="input" value={form.nombre} required placeholder="Ej: Válvulas de comando modulares"
                onChange={e => setForm({ ...form, nombre: e.target.value })} />
            </div>
            <label className="text-sm flex items-center gap-2 pb-2">
              <input type="checkbox" checked={form.activo} onChange={e => setForm({ ...form, activo: e.target.checked })} /> Activo
            </label>
          </div>

          <div>
            <label className="text-sm">Categorías del grupo ({form.categorias.length} elegidas)</label>
            <input className="input mb-2" placeholder="Buscar categoría…" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
            <div className="border border-slate-200 rounded max-h-64 overflow-auto p-2 grid md:grid-cols-2 gap-x-4">
              {visibles.map(c => (
                <label key={c.id} className="text-xs flex items-start gap-2 py-0.5">
                  <input type="checkbox" className="mt-0.5" checked={form.categorias.includes(c.id)} onChange={() => toggleCat(c.id)} />
                  <span>{c.etiqueta}</span>
                </label>
              ))}
              {visibles.length === 0 && <span className="text-xs text-slate-400">Sin resultados</span>}
            </div>
            <p className="text-xs text-slate-500 mt-1">Elegir una categoría raíz incluye todas sus subcategorías.</p>
          </div>

          <div>
            <label className="text-sm">Escalones</label>
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500"><tr><th>Origen</th><th>Cant. mínima</th><th>% descuento</th><th></th></tr></thead>
              <tbody>
                {form.escalones.map((x, i) => (
                  <tr key={i}>
                    <td className="pr-2 py-1">
                      <select className="input" value={x.origen} onChange={e => setEsc(i, { origen: e.target.value })}>
                        <option value="Nacional">Nacional (pesos)</option>
                        <option value="Importado">Importado (dólares)</option>
                        <option value="Indistinto">Indistinto</option>
                      </select>
                    </td>
                    <td className="pr-2"><input className="input" type="number" min="0" step="any" value={x.cantidad_minima}
                      onChange={e => setEsc(i, { cantidad_minima: Number(e.target.value) })} /></td>
                    <td className="pr-2"><input className="input" type="number" min="0" max="100" step="any" value={x.descuento_pct}
                      onChange={e => setEsc(i, { descuento_pct: Number(e.target.value) })} /></td>
                    <td className="text-right">
                      <button type="button" className="text-xs text-red-600 underline"
                        onClick={() => setForm({ ...form, escalones: form.escalones.filter((_, k) => k !== i) })}>quitar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" className="text-sm underline mt-1"
              onClick={() => setForm({ ...form, escalones: [...form.escalones, { origen: 'Nacional', cantidad_minima: 10, descuento_pct: 10 }] })}>
              + agregar escalón
            </button>
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn" onClick={() => setForm(null)}>Cancelar</button>
            <button className="btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar grupo'}</button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {grupos.map(g => (
          <div key={g.id} className="card">
            <div className="flex justify-between items-start gap-3">
              <div>
                <h3 className="font-semibold text-brand">{g.nombre}{!g.activo && <span className="text-xs text-slate-400 ml-2">(inactivo)</span>}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {g.grupo_categorias.map(x => etiquetas.get(x.categoria_id)).filter(Boolean).sort().join(' · ') || 'Sin categorías'}
                </p>
              </div>
              <div className="flex gap-3 text-xs shrink-0">
                <button className="underline" onClick={() => editar(g)}>editar</button>
                <button className="text-red-600 underline" onClick={() => borrarGrupo(g)}>borrar</button>
              </div>
            </div>
            <table className="w-full text-sm mt-2">
              <thead className="text-left text-slate-500"><tr><th>Origen</th><th>Cant. mín.</th><th>% Dto</th></tr></thead>
              <tbody>
                {escalonesDe(g.id).map(r => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-1">{r.origen}</td><td>{r.cantidad_minima}</td>
                    <td className="font-medium text-green-700">{r.descuento_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {grupos.length === 0 && <div className="card text-center py-6 text-slate-400">No hay grupos cargados.</div>}
      </div>

      {sinGrupo.length > 0 && (
        <div className="card">
          <h3 className="font-semibold mb-1">Reglas antiguas sin grupo</h3>
          <p className="text-xs text-slate-500 mb-2">Ya no se aplican en los pedidos. Conviene borrarlas.</p>
          {sinGrupo.map(r => (
            <div key={r.id} className="flex justify-between text-sm border-t border-slate-100 py-1">
              <span>{r.nombre} — {r.origen}, {r.cantidad_minima}+ ({r.descuento_pct}%)</span>
              <button className="text-xs text-red-600 underline" onClick={() => borrarSueltas(r.id)}>borrar</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
