'use client';
import { useEffect, useMemo, useState } from 'react';
import { buscarCategoria, type CatBasica } from '@/lib/categoriasFotos';

type Fila = CatBasica & { archivo: string };
type Resultado = { archivo: string; ok: boolean; detalle: string };

const MAX_LADO = 1600;
const UMBRAL_BYTES = 1.5 * 1024 * 1024;

async function prepararImagen(file: File): Promise<File> {
  if (file.size <= UMBRAL_BYTES) return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * escala), h = Math.round(bmp.height * escala);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h);
    const blob: Blob | null = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.88));
    return blob ? new File([blob], file.name, { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

export default function FotosCategoriasPage() {
  const [cats, setCats] = useState<Fila[]>([]);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [hechos, setHechos] = useState(0);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [soloSinFoto, setSoloSinFoto] = useState(true);

  const cargar = () => fetch('/api/upload-categoria-masivo').then(r => r.json()).then(j => setCats(j.categorias ?? []));
  useEffect(() => { cargar(); }, []);

  const porId = useMemo(() => new Map(cats.map(c => [c.id, c])), [cats]);
  const ruta = (c: Fila) => {
    const partes = [c.nombre]; let p = c.parent_id ? porId.get(c.parent_id) : null;
    while (p) { partes.unshift(p.nombre); p = p.parent_id ? porId.get(p.parent_id) : null; }
    return partes.join(' / ');
  };
  const filas = useMemo(
    () => cats.map(c => ({ ...c, ruta: ruta(c) })).sort((a, b) => a.ruta.localeCompare(b.ruta)),
    [cats] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const visibles = soloSinFoto ? filas.filter(c => !c.imagen_url) : filas;
  const sinFoto = cats.filter(c => !c.imagen_url).length;

  const destino = (f: File) => {
    const r = buscarCategoria(cats, f.name);
    return r.ok ? { ok: true as const, texto: ruta(r.cat as Fila) } : { ok: false as const, texto: r.error };
  };

  const subirTodas = async () => {
    setSubiendo(true); setResultados([]); setHechos(0);
    const out: Resultado[] = []; const cola = [...archivos];
    const trabajador = async () => {
      while (cola.length) {
        const original = cola.shift()!; let r: Resultado;
        try {
          const file = await prepararImagen(original);
          const fd = new FormData(); fd.append('file', file);
          const res = await fetch('/api/upload-categoria-masivo', { method: 'POST', body: fd });
          const json = await res.json().catch(() => ({}));
          r = res.ok ? { archivo: original.name, ok: true, detalle: json.categoria }
                     : { archivo: original.name, ok: false, detalle: json.error || `Error ${res.status}` };
        } catch (e: any) { r = { archivo: original.name, ok: false, detalle: e?.message || 'Error de red' }; }
        out.push(r); setHechos(h => h + 1);
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador()]);
    out.sort((a, b) => Number(a.ok) - Number(b.ok) || a.archivo.localeCompare(b.archivo));
    setResultados(out); setSubiendo(false); setArchivos([]); cargar();
  };

  const okCount = resultados.filter(r => r.ok).length;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Subir fotos de categorías</h1>
        <p className="text-sm text-slate-500 mt-1">
          El <strong>nombre del archivo es el nombre de la categoría</strong> (por ejemplo <code>Grupo 0.jpg</code>). Sirve para subcategorías y para los grupos principales.
          Si dos categorías se llaman igual (como "Repuestos"), el archivo lleva la madre adelante: <code>Grupo 1 Serie A - Repuestos.jpg</code>.
          La tabla de abajo muestra el nombre exacto de cada archivo. Si la categoría ya tenía foto, se reemplaza.
        </p>
      </div>

      <div className="card space-y-4">
        <input type="file" multiple accept="image/*" disabled={subiendo}
          onChange={e => e.target.files && setArchivos(Array.from(e.target.files))} className="input" />
        {archivos.length > 0 && (
          <ul className="text-xs max-h-56 overflow-auto space-y-1">
            {archivos.map((f, i) => { const d = destino(f); return (
              <li key={i} className="flex justify-between gap-3">
                <span className="truncate">{f.name}</span>
                <span className={d.ok ? 'text-slate-500 text-right' : 'text-red-600 text-right'}>{d.ok ? '→ ' : '✗ '}{d.texto}</span>
              </li>); })}
          </ul>
        )}
        {(archivos.length > 0 || subiendo) && (
          <button onClick={subirTodas} disabled={subiendo} className="btn-primary w-full">
            {subiendo ? `Subiendo ${hechos} de ${archivos.length}...` : 'Subir todas las fotos'}
          </button>
        )}
      </div>

      {resultados.length > 0 && (
        <div className="card">
          <h3 className="font-semibold mb-1">Resultado</h3>
          <p className="text-sm text-slate-600 mb-3">
            <span className="text-green-700 font-medium">{okCount} correctas</span>
            {resultados.length - okCount > 0 && <> · <span className="text-red-700 font-medium">{resultados.length - okCount} con error</span></>}
          </p>
          <ul className="text-sm space-y-2">
            {resultados.map((r, i) => (
              <li key={i} className="flex justify-between items-center gap-3 border-b border-slate-100 pb-2">
                <span className="font-mono text-xs truncate">{r.archivo}</span>
                {r.ok ? <span className="text-green-600 font-medium whitespace-nowrap">✅ {r.detalle}</span>
                      : <span className="text-red-600 font-medium text-right">❌ {r.detalle}</span>}
              </li>))}
          </ul>
        </div>
      )}

      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Categorías ({cats.length - sinFoto} con foto, {sinFoto} sin foto)</h3>
          <label className="text-sm flex items-center gap-2">
            <input type="checkbox" checked={soloSinFoto} onChange={e => setSoloSinFoto(e.target.checked)} /> Solo las que no tienen foto
          </label>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b"><th className="py-1">Categoría</th><th>Nombre de archivo</th><th className="w-16">Foto</th></tr></thead>
          <tbody>
            {visibles.map(c => (
              <tr key={c.id} className="border-b border-slate-100">
                <td className="py-1 pr-2 text-slate-600">{c.ruta}</td>
                <td className="font-mono text-xs">{c.archivo}.jpg</td>
                <td>{c.imagen_url ? <img src={c.imagen_url} alt="" className="h-8 w-12 object-cover rounded" /> : <span className="text-slate-300">—</span>}</td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
