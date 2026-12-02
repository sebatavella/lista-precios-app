'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { CONFIGURADORES } from '@/lib/configuradores';

export type Cat = { id: string; nombre: string; parent_id: string | null; orden: number; imagen_url: string | null; color: string | null; configurador?: string | null };


const SelectorConfigurador = ({ valor, onChange }: { valor?: string | null; onChange: (v: string | null) => void }) => (
  <select className="input" value={valor ?? ''} onChange={e => onChange(e.target.value || null)} title="Configurador que se ofrece en esta categoría">
    <option value="">Sin configurador</option>
    {CONFIGURADORES.map(c => <option key={c.key} value={c.key}>{c.titulo}</option>)}
  </select>
);

export default function CategoriasManager({ categoriasIniciales }: { categoriasIniciales: Cat[] }) {
  const supabase = createClient();
  const [cats, setCats] = useState(categoriasIniciales);
  const [nueva, setNueva] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<Cat | null>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);

  async function refrescar() {
    const { data } = await supabase.from('categorias')
      .select('*').order('orden').order('nombre');
    setCats(data ?? []);
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nueva.trim()) return;
    const { error } = await supabase.from('categorias').insert({
      nombre: nueva.trim(),
      parent_id: parentId || null,
      orden: 0
    });
    if (error) return setError(error.message);
    setNueva(''); setParentId('');
    await refrescar();
  }

  async function guardarEdicion() {
    if (!editando) return;
    const { error } = await supabase.from('categorias')
      .update({ nombre: editando.nombre, parent_id: editando.parent_id, color: editando.color, configurador: editando.configurador || null })
      .eq('id', editando.id);
    if (error) return setError(error.message);
    setEditando(null);
    await refrescar();
  }

  async function borrar(id: string) {
    if (!confirm('¿Borrar esta categoría?')) return;
    setError(null);
    const llamar = (force: boolean) => fetch('/api/categorias', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, force }),
    });
    let res = await llamar(false);
    let j = await res.json().catch(() => ({}));
    if (res.status === 409 && j.confirmar) {
      if (!confirm(`Esta categoría tiene ${j.productos} producto(s). Si la borrás quedan sin categoría. ¿Borrar igual?`)) return;
      res = await llamar(true);
      j = await res.json().catch(() => ({}));
    }
    if (!res.ok) { alert(j.error ?? 'No se pudo borrar'); return setError(j.error ?? 'No se pudo borrar'); }
    await refrescar();
  }

  async function subirFoto(catId: string, file: File) {
    setSubiendo(catId);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('categoria_id', catId);

    const res = await fetch('/api/upload-categoria', { method: 'POST', body: formData });
    const json = await res.json();
    setSubiendo(null);

    if (res.ok) {
      await refrescar();
    } else {
      alert('Error al subir la foto: ' + json.error);
    }
  }

  const raiz = cats.filter(c => !c.parent_id);
  const hijosDe = (id: string) => cats.filter(c => c.parent_id === id);

  return (
    <>
      <form onSubmit={crear} className="card flex gap-2 items-end flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <label className="text-sm">Nombre</label>
          <input className="input" value={nueva} onChange={e => setNueva(e.target.value)} required />
        </div>
        <div className="min-w-[200px]">
          <label className="text-sm">Categoría padre (opcional)</label>
          <select className="input" value={parentId} onChange={e => setParentId(e.target.value)}>
            <option value="">— Raíz —</option>
            {cats.map(c => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        </div>
        <button className="btn-primary">Crear</button>
      </form>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="card">
        <ul className="space-y-4">
          {raiz.map(c => (
            <li key={c.id} className="border-b border-slate-100 pb-4 last:border-0">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  {/* Foto de la categoría */}
                  <div className="w-12 h-12 bg-slate-100 rounded flex-shrink-0 flex items-center justify-center overflow-hidden border" style={{ borderColor: c.color || '#e2e8f0' }}>
                    {c.imagen_url ? (
                      <img src={c.imagen_url} alt={c.nombre} className="object-cover w-full h-full" />
                    ) : (
                      <span className="text-[8px] text-slate-400">Sin foto</span>
                    )}
                  </div>
                  <div>
                    <span className="font-medium text-lg">{c.nombre}</span>
                    {c.configurador && <span className="ml-2 text-[10px] bg-blue-50 text-brand px-1.5 py-0.5 rounded">🛠️ {c.configurador}</span>}
                    <div className="flex items-center gap-2 mt-1">
                      <label className="text-[10px] text-brand underline cursor-pointer">
                        {subiendo === c.id ? 'Subiendo...' : 'Cambiar foto'}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) subirFoto(c.id, file);
                        }} disabled={subiendo === c.id} />
                      </label>
                      <span className="text-slate-300">|</span>
                      <button className="text-[10px] text-brand underline" onClick={() => setEditando(c)}>editar</button>
                      <span className="text-slate-300">|</span>
                      <button className="text-[10px] text-red-600 underline" onClick={() => borrar(c.id)}>borrar</button>
                    </div>
                  </div>
                </div>
                {editando?.id === c.id && (
                  <div className="flex gap-2 items-center">
                    <input className="input" value={editando.nombre} onChange={e => setEditando({ ...editando, nombre: e.target.value })} />
                    <input type="color" value={editando.color || '#1e40af'} onChange={e => setEditando({ ...editando, color: e.target.value })} className="h-8 w-12" />
                    <SelectorConfigurador valor={editando.configurador} onChange={v => setEditando({ ...editando, configurador: v })} />
                    <button className="btn-primary" onClick={guardarEdicion}>Guardar</button>
                    <button className="btn-ghost" onClick={() => setEditando(null)}>Cancelar</button>
                  </div>
                )}
              </div>
              {hijosDe(c.id).length > 0 && (
                <ul className="ml-16 mt-2 space-y-2">
                  {hijosDe(c.id).map(h => (
                    <li key={h.id} className="flex flex-wrap gap-4 items-center text-sm bg-slate-50 p-2 rounded">
                      <div className="w-8 h-8 bg-white rounded border flex-shrink-0 flex items-center justify-center overflow-hidden">
                        {h.imagen_url ? <img src={h.imagen_url} alt={h.nombre} className="object-cover w-full h-full" /> : <span className="text-[8px] text-slate-400">S/F</span>}
                      </div>
                      <span className="font-medium flex-1">{h.nombre}{h.configurador && <span className="ml-2 text-[10px] bg-blue-50 text-brand px-1.5 py-0.5 rounded">🛠️ {h.configurador}</span>}</span>
                      <div className="flex items-center gap-2">
                        <label className="text-[10px] text-brand underline cursor-pointer">
                          {subiendo === h.id ? '...' : 'Foto'}
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) subirFoto(h.id, file);
                          }} disabled={subiendo === h.id} />
                        </label>
                        <button className="text-[10px] text-brand underline" onClick={() => setEditando(h)}>editar</button>
                        <button className="text-[10px] text-red-600 underline" onClick={() => borrar(h.id)}>borrar</button>
                      </div>
                      {editando?.id === h.id && (
                        <div className="flex gap-2 items-center basis-full">
                          <input className="input" value={editando.nombre} onChange={e => setEditando({ ...editando, nombre: e.target.value })} />
                          <SelectorConfigurador valor={editando.configurador} onChange={v => setEditando({ ...editando, configurador: v })} />
                          <button className="btn-primary" onClick={guardarEdicion}>Guardar</button>
                          <button className="btn-ghost" onClick={() => setEditando(null)}>Cancelar</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}