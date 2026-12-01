'use client';
import { useState } from 'react';

export default function SubirFotosPage() {
  const [archivos, setArchivos] = useState<File[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [resultados, setResultados] = useState<{ sku: string; ok: boolean; error?: string }[]>([]);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setArchivos(Array.from(e.target.files));
    }
  };

  const subirTodas = async () => {
    if (archivos.length === 0) return;
    setSubiendo(true);
    setResultados([]);

    const nuevosResultados: any[] = [];

    for (const file of archivos) {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload-masivo', { method: 'POST', body: formData });
      const json = await res.json();
      
      const sku = file.name.replace(/\.[^.]+$/, '');
      
      if (res.ok) {
        nuevosResultados.push({ sku, ok: true });
      } else {
        nuevosResultados.push({ sku, ok: false, error: json.error });
      }
    }

    setResultados(nuevosResultados);
    setSubiendo(false);
    setArchivos([]); // Limpiamos la lista
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Subir Fotos Masivamente</h1>
        <p className="text-sm text-slate-500 mt-1">
          Seleccioná varias imágenes a la vez. <strong>Importante:</strong> El nombre de cada archivo debe ser el SKU del producto (ej: <code>7.202.512.022.jpg</code>).
        </p>
      </div>

      <div className="card">
        <input 
          type="file" 
          multiple 
          accept="image/*" 
          onChange={handleFiles} 
          className="input" 
        />
        
        {archivos.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-medium mb-2">{archivos.length} archivos seleccionados:</p>
            <ul className="text-xs text-slate-500 max-h-40 overflow-auto space-y-1 mb-4">
              {archivos.map((f, i) => (
                <li key={i} className="flex justify-between">
                  <span>{f.name}</span>
                  <span className="text-slate-400">SKU: {f.name.split('.')[0]}</span>
                </li>
              ))}
            </ul>
            <button onClick={subirTodas} disabled={subiendo} className="btn-primary w-full">
              {subiendo ? `Subiendo (0/${archivos.length})...` : 'Subir Todas las Fotos'}
            </button>
          </div>
        )}
      </div>

      {resultados.length > 0 && (
        <div className="card">
          <h3 className="font-semibold mb-4">Resultados de la subida</h3>
          <ul className="text-sm space-y-2">
            {resultados.map((r, i) => (
              <li key={i} className="flex justify-between items-center border-b border-slate-100 pb-2">
                <span className="font-mono text-xs">{r.sku}</span>
                {r.ok ? (
                  <span className="text-green-600 font-medium">✅ Subida correcta</span>
                ) : (
                  <span className="text-red-600 font-medium">❌ Error: {r.error}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}