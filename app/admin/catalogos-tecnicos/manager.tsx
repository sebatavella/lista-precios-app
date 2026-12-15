'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Categoria = { id: string; nombre: string };

export default function CatalogosManager({ catalogosIniciales, categorias }: { catalogosIniciales: any[], categorias: Categoria[] }) {
  const supabase = createClient();
  const [catalogos, setCatalogos] = useState(catalogosIniciales);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refrescar() {
    const { data } = await supabase.from('catalogos_tecnicos').select('*, categorias(nombre)').order('created_at', { ascending: false });
    setCatalogos(data ?? []);
  }

  async function subir(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !nombre) return;
    setLoading(true); setError(null);

    try {
      // 1) pedir una URL firmada; 2) subir el PDF directo a Storage (sin pasar por el servidor); 3) registrar
      const r1 = await fetch('/api/catalogos/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'firmar', nombre })
      });
      const j1 = await r1.json().catch(() => ({}));
      if (!r1.ok) { setLoading(false); return setError(j1.error ?? 'No se pudo preparar la subida'); }

      const { error: upErr } = await supabase.storage.from('catalogos-tecnicos')
        .uploadToSignedUrl(j1.path, j1.token, file, { contentType: 'application/pdf' });
      if (upErr) { setLoading(false); return setError('No se pudo subir el PDF: ' + upErr.message); }

      const r2 = await fetch('/api/catalogos/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'registrar', path: j1.path, nombre, descripcion, categoria_id: categoriaId })
      });
      const j2 = await r2.json().catch(() => ({}));
      setLoading(false);
      if (!r2.ok) return setError(j2.error ?? 'No se pudo guardar el catálogo');
    } catch (err: any) {
      setLoading(false);
      return setError('Falló la subida: ' + (err?.message ?? 'error de red'));
    }

    setNombre(''); setDescripcion(''); setCategoriaId(''); setFile(null);
    await refrescar();
  }

  async function borrar(id: string) {
    if (!confirm('¿Borrar catálogo?')) return;
    await supabase.from('catalogos_tecnicos').delete().eq('id', id);
    await refrescar();
  }

  return (
    <>
      <form onSubmit={subir} className="card space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Nombre del catálogo</label>
            <input className="input" value={nombre} onChange={e => setNombre(e.target.value)} required placeholder="Ej: VCD 80 - Válvulas Monoblock" />
          </div>
          <div>
            <label className="text-sm font-medium">Categoría (opcional)</label>
            <select className="input" value={categoriaId} onChange={e => setCategoriaId(e.target.value)}>
              <option value="">— Sin categoría —</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Descripción breve</label>
            <input className="input" value={descripcion} onChange={e => setDescripcion(e.target.value)} placeholder="Ej: Especificaciones técnicas y dimensiones." />
          </div>
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Archivo PDF</label>
            <input type="file" accept=".pdf" onChange={e => setFile(e.target.files?.[0] || null)} className="input" required />
          </div>
        </div>
        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? 'Subiendo...' : 'Subir Catálogo'}
        </button>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>

      <div className="card">
        <h3 className="font-semibold mb-4">Catálogos subidos</h3>
        <ul className="space-y-2">
          {catalogos.map(c => (
            <li key={c.id} className="flex justify-between items-center border-b border-slate-100 pb-2">
              <div>
                <div className="font-medium">{c.nombre}</div>
                <div className="text-xs text-slate-500">{c.categorias?.nombre || 'Sin categoría'}</div>
              </div>
              <div className="flex gap-3 items-center">
                <a href={c.archivo_url} target="_blank" className="text-xs text-brand underline">Ver PDF</a>
                <button onClick={() => borrar(c.id)} className="text-xs text-red-600 underline">Borrar</button>
              </div>
            </li>
          ))}
          {catalogos.length === 0 && <p className="text-slate-400 text-sm">No hay catálogos subidos.</p>}
        </ul>
      </div>
    </>
  );
}