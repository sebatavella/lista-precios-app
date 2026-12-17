'use client';
import { useState } from 'react';
import * as XLSX from 'xlsx';
import { productoSchema, type ProductoCSV } from '@/lib/schemas';
import { calcularSiguienteVersion } from '@/lib/utils';

type Modo = 'completo' | 'solo_precios' | 'solo_nuevos';

type Previa = {
  modo: Modo; total: number; nuevos: number; muestraNuevos: string[];
  cambiosPrecio: number;
  muestraCambios: Array<{ sku: string; nombre: string; antes: number | null; despues: number | null; moneda: string; pct: number | null }>;
  sinCambios: number; nuevosIgnorados: number; yaExisten?: number; reactivar: number; desactivar: number;
  muestraDesactivar: Array<{ sku: string; nombre: string }>;
  errores: Array<{ sku: string; error: string }>;
};

const fmt = (n: number | null) => n === null ? 'Consultar' : n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

export default function ImportarPage() {
  const [filas, setFilas] = useState<ProductoCSV[]>([]);
  const [erroresTotal, setErroresTotal] = useState(0);
  const [errores, setErrores] = useState<Array<{ fila: number; error: string }>>([]);
  const [importing, setImporting] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [modo, setModo] = useState<Modo>('completo');
  const [aceptoBajas, setAceptoBajas] = useState(false);

  const [nuevaVersion, setNuevaVersion] = useState('');
  const [resumenCambios, setResumenCambios] = useState('');

  function descargarModelo() {
    const ws = XLSX.utils.aoa_to_sheet([
      ['sku', 'nombre', 'descripcion', 'categoria', 'tipo', 'origen', 'moneda', 'precio_neto', 'iva_pct', 'imagen_url'],
      ['0.001.000.001', 'Ejemplo de producto', 'Descripción opcional', 'Sección/Subsección', '', 'Indistinto', 'ARS', 12345.67, 21, ''],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Productos');
    XLSX.writeFile(wb, 'modelo-importacion-productos.xlsx');
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPrevia(null); setAceptoBajas(false); setResultado(null);

    fetch('/api/version-actual')
      .then(r => r.json())
      .then(data => setNuevaVersion(calcularSiguienteVersion(data.version)))
      .catch(() => setNuevaVersion(''));

    const reader = new FileReader();
    reader.onload = ev => {
      const wb = XLSX.read(ev.target?.result, { type: 'binary' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<any>(ws, { defval: null });

      const ok: ProductoCSV[] = [];
      const errs: Array<{ fila: number; error: string }> = [];
      raw.forEach((r, i) => {
        // Filas totalmente vacías (típico de hojas con fórmulas que llegan hasta el final) se ignoran
        if (!Object.values(r).some(v => v !== null && String(v).trim() !== '')) return;
        const limpio: any = {};
        Object.keys(r).forEach(key => { limpio[key.trim().replace(/[\r\n]/g, '')] = r[key]; });
        // Celdas vacías -> null
        Object.keys(limpio).forEach(k => { if (limpio[k] === '') limpio[k] = null; });
        const parsed = productoSchema.safeParse(limpio);
        if (parsed.success) ok.push(parsed.data);
        else errs.push({ fila: i + 2, error: parsed.error.issues.map(x => x.message).join(', ') });
      });
      setFilas(ok); setErroresTotal(errs.length); setErrores(errs.slice(0, 50));
    };
    reader.readAsBinaryString(file);
  }

  async function llamar(vistaPrevia: boolean) {
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productos: filas, resumenCambios, modo, vistaPrevia }),
    });
    const json = await res.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
    return { ok: res.ok, json };
  }

  async function revisar() {
    setRevisando(true); setResultado(null); setPrevia(null); setAceptoBajas(false);
    const { ok, json } = await llamar(true);
    setRevisando(false);
    if (!ok) { setResultado(`Error: ${json.error}`); return; }
    setPrevia(json);
  }

  async function confirmar() {
    setImporting(true); setResultado(null);
    const { ok, json } = await llamar(false);
    setImporting(false);
    if (!ok) { setResultado(`Error: ${json.error}`); return; }
    setResultado(
      json.modo === 'solo_precios'
        ? `¡Listo! Precios actualizados: ${json.preciosActualizados} | Nueva versión: ${json.nuevaVersion}`
        : json.modo === 'solo_nuevos'
        ? `¡Listo! Productos nuevos agregados: ${json.nuevos} | Nueva versión: ${json.nuevaVersion}`
        : `¡Listo! Importados: ${json.upserted} (nuevos: ${json.nuevos}) | Desactivados: ${json.desactivados} | Nueva versión: ${json.nuevaVersion}`
    );
    setFilas([]); setPrevia(null); setResumenCambios('');
  }

  const necesitaAceptar = !!previa && previa.desactivar > 0;

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Importar productos</h1>
        <button className="btn-ghost" onClick={descargarModelo}>⬇ Descargar modelo de Excel</button>
      </div>

      <p className="text-sm text-slate-600">
        Columnas: <code>sku, nombre, descripcion, categoria, tipo, origen, moneda, precio_neto, iva_pct, imagen_url</code>
        <br />- <b>categoria</b>: jerarquía separada por <code>/</code> (ej: <code>Bombas/Grupo 1 A</code>)
        <br />- <b>origen</b>: <code>Nacional</code>, <code>Importado</code> o <code>Indistinto</code> &nbsp;·&nbsp; <b>moneda</b>: <code>ARS</code> o <code>USD</code>
        <br />- <b>precio_neto</b>: si está vacío, el producto queda como "Consultar"
        <br />- <b>imagen_url</b>: si queda vacía, se conserva la imagen que el producto ya tiene
      </p>

      <div className="card space-y-2">
        <div className="font-medium text-sm">¿Qué querés hacer?</div>
        <label className="flex gap-2 text-sm items-start">
          <input type="radio" checked={modo === 'completo'} onChange={() => { setModo('completo'); setPrevia(null); }} />
          <span><b>Actualización completa</b>: crea y actualiza productos, y <b>desactiva</b> los que no vengan en el archivo.</span>
        </label>
        <label className="flex gap-2 text-sm items-start">
          <input type="radio" checked={modo === 'solo_nuevos'} onChange={() => { setModo('solo_nuevos'); setPrevia(null); }} />
          <span><b>Solo agregar productos nuevos</b>: crea los SKU que todavía no existen. No modifica ni desactiva ninguno de los existentes. La categoría puede ser solo el nombre de la subcategoría.</span>
        </label>
        <label className="flex gap-2 text-sm items-start">
          <input type="radio" checked={modo === 'solo_precios'} onChange={() => { setModo('solo_precios'); setPrevia(null); }} />
          <span><b>Solo precios</b>: actualiza precio, moneda e IVA de los productos que ya existen. No crea, no desactiva y no toca nombres, categorías ni imágenes.</span>
        </label>
      </div>

      <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} className="input" />

      {errores.length > 0 && (
        <div className="card border-red-200 bg-red-50">
          <h3 className="font-semibold text-red-700 mb-2">Filas con errores ({erroresTotal}) — se omitirán{erroresTotal > errores.length ? ` (se muestran las primeras ${errores.length})` : ''}</h3>
          <ul className="text-sm text-red-700 max-h-40 overflow-auto space-y-1">
            {errores.map((e, i) => <li key={i}>Fila {e.fila}: {e.error}</li>)}
          </ul>
        </div>
      )}

      {filas.length > 0 && !previa && (
        <div className="card space-y-3">
          <div className="text-sm">Archivo leído: <b>{filas.length}</b> productos válidos.</div>
          <button className="btn-primary" onClick={revisar} disabled={revisando}>
            {revisando ? 'Revisando...' : 'Revisar cambios antes de aplicar'}
          </button>
          <div className="text-xs text-slate-500">Todavía no se modifica nada: primero ves qué va a cambiar.</div>
        </div>
      )}

      {previa && (
        <div className="card space-y-4">
          <h3 className="font-semibold">Qué va a pasar</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
            {previa.modo !== 'solo_precios' && <Cuadro n={previa.nuevos} t="Productos nuevos" />}
            {previa.modo !== 'solo_nuevos' && <Cuadro n={previa.cambiosPrecio} t="Precios que cambian" />}
            {previa.modo !== 'solo_nuevos' && <Cuadro n={previa.sinCambios} t="Sin cambios" />}
            {previa.modo === 'solo_nuevos' && <Cuadro n={previa.yaExisten ?? 0} t="Ya existen (no se tocan)" />}
            {previa.modo === 'completo' && <Cuadro n={previa.reactivar} t="Se reactivan" />}
            {previa.modo === 'completo' && <Cuadro n={previa.desactivar} t="Se desactivan" alerta={previa.desactivar > 0} />}
            {previa.modo === 'solo_precios' && <Cuadro n={previa.nuevosIgnorados} t="SKU nuevos (ignorados)" />}
          </div>

          {previa.muestraCambios.length > 0 && (
            <div>
              <div className="text-sm font-medium mb-1">Cambios de precio (primeros {previa.muestraCambios.length})</div>
              <div className="max-h-56 overflow-auto text-xs border border-slate-200 rounded">
                <table className="w-full">
                  <thead className="text-left text-slate-500 bg-slate-50 sticky top-0">
                    <tr><th className="p-2">SKU</th><th className="p-2">Producto</th><th className="p-2 text-right">Antes</th><th className="p-2 text-right">Después</th><th className="p-2 text-right">Var.</th></tr>
                  </thead>
                  <tbody>
                    {previa.muestraCambios.map(c => (
                      <tr key={c.sku} className="border-t border-slate-100">
                        <td className="p-2 font-mono">{c.sku}</td>
                        <td className="p-2">{c.nombre}</td>
                        <td className="p-2 text-right">{fmt(c.antes)}</td>
                        <td className="p-2 text-right">{fmt(c.despues)} {c.moneda}</td>
                        <td className={`p-2 text-right ${c.pct !== null && Math.abs(c.pct) >= 30 ? 'text-red-600 font-semibold' : ''}`}>{c.pct === null ? '—' : `${c.pct > 0 ? '+' : ''}${c.pct}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {previa.muestraNuevos.length > 0 && (
            <div className="text-xs text-slate-600">Ejemplos de nuevos: {previa.muestraNuevos.join(', ')}{previa.nuevos > previa.muestraNuevos.length ? '…' : ''}</div>
          )}

          {previa.desactivar > 0 && (
            <div className="border border-amber-300 bg-amber-50 rounded p-3 text-sm space-y-2">
              <div className="font-medium text-amber-800">⚠ Se van a desactivar {previa.desactivar} productos que no están en el archivo</div>
              <ul className="text-xs text-amber-900 max-h-32 overflow-auto">
                {previa.muestraDesactivar.map(p => <li key={p.sku}><span className="font-mono">{p.sku}</span> — {p.nombre}</li>)}
                {previa.desactivar > previa.muestraDesactivar.length && <li>… y {previa.desactivar - previa.muestraDesactivar.length} más</li>}
              </ul>
              <label className="flex gap-2 items-center text-sm">
                <input type="checkbox" checked={aceptoBajas} onChange={e => setAceptoBajas(e.target.checked)} />
                Entiendo y quiero desactivarlos
              </label>
            </div>
          )}

          <div className="bg-brand/5 border border-brand/20 rounded-md p-3 text-sm">
            <div className="font-medium text-brand">Nueva versión a generar: <span className="font-mono font-bold">Rev. {nuevaVersion || '...'}</span></div>
            <input
              className="input mt-2"
              placeholder="Resumen de cambios para el historial (ej: Actualización precios Diciembre)"
              value={resumenCambios}
              onChange={e => setResumenCambios(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => { setPrevia(null); setFilas([]); }}>Cancelar</button>
            <button
              className="btn-primary"
              onClick={confirmar}
              disabled={importing || (necesitaAceptar && !aceptoBajas)}
            >
              {importing ? 'Aplicando...' : 'Confirmar y aplicar'}
            </button>
          </div>
        </div>
      )}

      {resultado && (
        <div className={`card text-sm ${resultado.startsWith('Error') ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-800'}`}>
          {resultado}
        </div>
      )}
    </div>
  );
}

function Cuadro({ n, t, alerta }: { n: number; t: string; alerta?: boolean }) {
  return (
    <div className={`rounded border p-2 text-center ${alerta ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
      <div className="text-xl font-semibold">{n}</div>
      <div className="text-xs text-slate-600">{t}</div>
    </div>
  );
}
