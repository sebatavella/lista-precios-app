'use client';
import { useState } from 'react';
import * as XLSX from 'xlsx';
import { productoSchema, type ProductoCSV } from '@/lib/schemas';
import { calcularSiguienteVersion } from '@/lib/utils';

export default function ImportarPage() {
  const [filas, setFilas] = useState<ProductoCSV[]>([]);
  const [errores, setErrores] = useState<Array<{ fila: number; error: string }>>([]);
  const [importing, setImporting] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  
  // Estados para el changelog
  const [nuevaVersion, setNuevaVersion] = useState('');
  const [resumenCambios, setResumenCambios] = useState('');

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Traer la versión actual para calcular la nueva
    fetch('/api/version-actual')
      .then(r => r.json())
      .then(data => setNuevaVersion(calcularSiguienteVersion(data.version)))
      .catch(() => setNuevaVersion(''));

    const reader = new FileReader();
    reader.onload = ev => {
      const data = ev.target?.result;
      const wb = XLSX.read(data, { type: 'binary' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<any>(ws, { defval: null });
      
      const ok: ProductoCSV[] = [];
      const errs: Array<{ fila: number; error: string }> = [];

      raw.forEach((r, i) => {
        // Limpiamos las claves del objeto (quitamos espacios, \r, \n)
        const limpio: any = {};
        Object.keys(r).forEach(key => {
          const k = key.trim().replace(/[\r\n]/g, '');
          limpio[k] = r[key];
        });

        const parsed = productoSchema.safeParse(limpio);
        if (parsed.success) ok.push(parsed.data);
        else errs.push({ fila: i + 2, error: parsed.error.issues.map(x => x.message).join(', ') });
      });
      
      setFilas(ok); 
      setErrores(errs); 
      setResultado(null);
    };
    reader.readAsBinaryString(file);
  }

  async function confirmar() {
    setImporting(true); setResultado(null);
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productos: filas, resumenCambios })
    });
    const json = await res.json();
    setImporting(false);
    
    if (!res.ok) { setResultado(`Error: ${json.error}`); return; }
    setResultado(`¡Éxito! Importados: ${json.upserted} | Desactivados: ${json.desactivados} | Nueva Versión: ${json.nuevaVersion}`);
    setFilas([]);
    setResumenCambios('');
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <h1 className="text-2xl font-semibold">Importar productos</h1>
      
      <p className="text-sm text-slate-600">
        Columnas esperadas: <code>sku, nombre, descripcion, categoria, tipo, origen, moneda, precio_neto, iva_pct, imagen_url, codigo_configurador</code>
        <br />- <b>categoria</b>: admite jerarquía separada por <code>/</code> (ej: <code>Bombas/Grupo 1 A</code>)
        <br />- <b>origen</b>: <code>Nacional</code>, <code>Importado</code> o <code>Indistinto</code>
        <br />- <b>precio_neto</b>: si está vacío, el producto queda como "Consultar"
        <br />- <b>codigo_configurador</b>: (opcional) el código armado para el configurador (ej: <code>G1A-D-22-E-F-F-L</code>)
      </p>
      
      <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} className="input" />

      {errores.length > 0 && (
        <div className="card border-red-200 bg-red-50">
          <h3 className="font-semibold text-red-700 mb-2">Errores ({errores.length})</h3>
          <ul className="text-sm text-red-700 max-h-40 overflow-auto space-y-1">
            {errores.map((e, i) => <li key={i}>Fila {e.fila}: {e.error}</li>)}
          </ul>
        </div>
      )}

      {filas.length > 0 && (
        <div className="card space-y-4">
          <h3 className="font-semibold">Confirmar Importación</h3>
          
          <div className="bg-brand/5 border border-brand/20 rounded-md p-3 text-sm">
            <div className="font-medium text-brand">Nueva versión a generar: <span className="font-mono font-bold">Rev. {nuevaVersion || '...'}</span></div>
            <p className="text-slate-600 mt-1">Ingresá un breve resumen de los cambios para el historial:</p>
            <input 
              className="input mt-2" 
              placeholder="Ej: Actualización precios Octubre, nuevos productos..." 
              value={resumenCambios}
              onChange={e => setResumenCambios(e.target.value)}
            />
          </div>

          <div className="max-h-80 overflow-auto text-xs border border-slate-200 rounded">
            <table className="w-full">
              <thead className="text-left text-slate-500 bg-slate-50 sticky top-0">
                <tr>
                  <th className="p-2">SKU</th>
                  <th className="p-2">Nombre</th>
                  <th className="p-2">Tipo</th>
                  <th className="p-2">Origen</th>
                  <th className="p-2">Moneda</th>
                  <th className="p-2 text-right">Precio Neto</th>
                  <th className="p-2">Cód. Config.</th>
                </tr>
              </thead>
              <tbody>
                {filas.slice(0, 50).map((f, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="p-2 font-mono">{f.sku}</td>
                    <td className="p-2">{f.nombre}</td>
                    <td className="p-2">{f.tipo ?? '—'}</td>
                    <td className="p-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                        f.origen === 'Nacional' ? 'bg-blue-100 text-blue-700' :
                        f.origen === 'Importado' ? 'bg-orange-100 text-orange-700' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {f.origen}
                      </span>
                    </td>
                    <td className="p-2">{f.moneda}</td>
                    <td className="p-2 text-right">{f.precio_neto === null ? <i>Consultar</i> : f.precio_neto}</td>
                    <td className="p-2 font-mono text-[10px] text-slate-500">{f.codigo_configurador || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filas.length > 50 && <div className="p-2 text-center text-slate-400">... y {filas.length - 50} productos más</div>}
          </div>

          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setFilas([])}>Cancelar</button>
            <button className="btn-primary" onClick={confirmar} disabled={importing}>
              {importing ? 'Importando...' : 'Confirmar e Importar'}
            </button>
          </div>
        </div>
      )}

      {resultado && <div className="card border-green-200 bg-green-50 text-green-800 text-sm">{resultado}</div>}
    </div>
  );
}