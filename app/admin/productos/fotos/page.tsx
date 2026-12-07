'use client';
import { useState } from 'react';
import { skuDesdeNombreArchivo } from '@/lib/archivos';

type Resultado = { archivo: string; ok: boolean; detalle: string };

const MAX_LADO = 1600;      // px
const UMBRAL_BYTES = 1.5 * 1024 * 1024;

// Achica la imagen en el navegador si es grande (evita el límite de tamaño de subida y acelera todo).
// Los PNG con transparencia se aplanan sobre fondo blanco al pasar a JPG.
async function prepararImagen(file: File): Promise<File> {
  if (file.size <= UMBRAL_BYTES) return file; // chica: se sube tal cual
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * escala), h = Math.round(bmp.height * escala);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob: Blob | null = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.88));
    if (!blob) return file;
    return new File([blob], file.name, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export default function SubirFotosPage() {
  const [archivos, setArchivos] = useState<File[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [hechos, setHechos] = useState(0);
  const [sobrescribir, setSobrescribir] = useState(false);
  const [resultados, setResultados] = useState<Resultado[]>([]);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setArchivos(Array.from(e.target.files));
  };

  const skuDe = (nombre: string) => skuDesdeNombreArchivo(nombre);
  const esPatron = (nombre: string) => skuDe(nombre).split('.').some(s => /^x+$/i.test(s));

  const subirTodas = async () => {
    if (archivos.length === 0) return;
    setSubiendo(true);
    setResultados([]);
    setHechos(0);

    const out: Resultado[] = [];
    const cola = [...archivos];
    const trabajador = async () => {
      while (cola.length) {
        const original = cola.shift()!;
        let r: Resultado;
        try {
          const file = await prepararImagen(original);
          const fd = new FormData();
          fd.append('file', file);
          if (sobrescribir) fd.append('sobrescribir', '1');
          const res = await fetch('/api/upload-masivo', { method: 'POST', body: fd });
          const json = await res.json().catch(() => ({}));
          r = res.ok
            ? { archivo: original.name, ok: true, detalle: `${json.actualizados} producto${json.actualizados === 1 ? '' : 's'}` }
            : { archivo: original.name, ok: false, detalle: json.error || `Error ${res.status}` };
        } catch (e: any) {
          r = { archivo: original.name, ok: false, detalle: e?.message || 'Error de red' };
        }
        out.push(r);
        setHechos(h => h + 1);
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador()]);

    out.sort((a, b) => Number(a.ok) - Number(b.ok) || a.archivo.localeCompare(b.archivo));
    setResultados(out);
    setSubiendo(false);
    setArchivos([]);
  };

  const okCount = resultados.filter(r => r.ok).length;
  const errCount = resultados.length - okCount;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Subir fotos de productos</h1>
        <p className="text-sm text-slate-500 mt-1">
          Seleccioná varias imágenes a la vez. El <strong>nombre del archivo</strong> indica a qué producto va:
        </p>
        <ul className="text-sm text-slate-600 mt-2 space-y-1 list-disc pl-5">
          <li><strong>Un producto:</strong> el nombre empieza con el SKU, por ejemplo <code>7.202.512.022.jpg</code> o <code>7.202.512.022 BG1A D 22 EF8FL.jpg</code> (lo que viene después del SKU se ignora). Si ya tenía foto, la reemplaza.</li>
          <li>
            <strong>Una familia de productos:</strong> reemplazá los grupos finales por <code>xxx</code>, por ejemplo{' '}
            <code>7.202.xxx.xxx.jpg</code> pone la misma foto a todos los SKU que empiezan con 7.202.
            Por defecto <em>solo completa los que todavía no tienen foto</em>, así una foto de familia no pisa las fotos propias.
          </li>
          <li>Las fotos grandes se achican solas antes de subir (máx. 1600 px).</li>
        </ul>
      </div>

      <div className="card space-y-4">
        <input type="file" multiple accept="image/*" onChange={handleFiles} className="input" disabled={subiendo} />

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sobrescribir} onChange={e => setSobrescribir(e.target.checked)} disabled={subiendo} />
          En las fotos de familia (<code>xxx</code>), reemplazar también las fotos que ya existen
        </label>

        {archivos.length > 0 && (
          <div>
            <p className="text-sm font-medium mb-2">{archivos.length} archivos seleccionados:</p>
            <ul className="text-xs text-slate-500 max-h-48 overflow-auto space-y-1 mb-4">
              {archivos.map((f, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="truncate">{f.name}</span>
                  <span className="text-slate-400 whitespace-nowrap">
                    {esPatron(f.name) ? 'familia' : 'SKU'}: {skuDe(f.name)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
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
          <p className="text-sm text-slate-600 mb-4">
            <span className="text-green-700 font-medium">{okCount} correctas</span>
            {errCount > 0 && <> · <span className="text-red-700 font-medium">{errCount} con error</span></>}
          </p>
          <ul className="text-sm space-y-2">
            {resultados.map((r, i) => (
              <li key={i} className="flex justify-between items-center gap-3 border-b border-slate-100 pb-2">
                <span className="font-mono text-xs truncate">{r.archivo}</span>
                {r.ok
                  ? <span className="text-green-600 font-medium whitespace-nowrap">✅ {r.detalle}</span>
                  : <span className="text-red-600 font-medium text-right">❌ {r.detalle}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
