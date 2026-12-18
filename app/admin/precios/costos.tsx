'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { etiquetasCategorias, fmtFactor, parseFactor } from '@/lib/precios';

type Cat = { id: string; nombre: string; parent_id: string | null; margen: number | null };
type Previa = {
  cadena: number[]; total: number; totalErrores: number; errores: { sku: string; error: string }[];
  muestra: { sku: string; nombre: string; moneda: string; costo: number; margen: number; dto: number; antes: number | null; despues: number }[];
};

const fmt = (n: number | null, m = 'ARS') => n === null ? '—' : (m === 'USD' ? 'USD ' : '$ ') + n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const norm = (k: string) => k.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');

async function post(body: any) {
  const r = await fetch('/api/precios/costos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, json: await r.json().catch(() => ({})) };
}

export default function CostosPanel({ categorias, cadena }: { categorias: Cat[]; cadena: number[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [cadenaTxt, setCadenaTxt] = useState(cadena.map(fmtFactor).join('  '));
  const [filas, setFilas] = useState<any[] | null>(null);
  const [archivo, setArchivo] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [cargando, setCargando] = useState(false);
  const [buscar, setBuscar] = useState('');
  const [margenes, setMargenes] = useState<Record<string, string>>(
    Object.fromEntries(categorias.map(c => [c.id, c.margen === null ? '' : String(c.margen).replace('.', ',')])));
  const etiquetas = useMemo(() => etiquetasCategorias(categorias), [categorias]);
  const lista = useMemo(() => categorias
    .map(c => ({ c, et: etiquetas.get(c.id) ?? c.nombre }))
    .filter(x => !buscar.trim() || x.et.toLowerCase().includes(buscar.trim().toLowerCase()))
    .sort((a, b) => a.et.localeCompare(b.et, 'es')), [categorias, etiquetas, buscar]);

  async function guardarCadena() {
    const c = cadenaTxt.split(/[\s;]+/).filter(Boolean).map(parseFactor);
    const { ok, json } = await post({ accion: 'guardar_cadena', cadena: c });
    setMsg(ok ? { tipo: 'ok', texto: 'Descuentos guardados.' } : { tipo: 'error', texto: json.error ?? 'Error' });
    setPrevia(null);
  }
  async function guardarMargen(id: string) {
    const t = (margenes[id] ?? '').trim();
    const { ok, json } = await post({ accion: 'margen_categoria', categoria_id: id, margen: t === '' ? null : parseFactor(t) });
    if (!ok) setMsg({ tipo: 'error', texto: json.error ?? 'Error' });
    else { setMsg(null); setPrevia(null); }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setPrevia(null); setMsg(null); setArchivo(f.name);
    const rd = new FileReader();
    rd.onload = ev => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'binary' });
        const raw = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]], { defval: null });
        const out = raw.map(r => {
          const o: any = {};
          for (const k of Object.keys(r)) {
            const n = norm(k);
            if (['sku', 'codigo', 'cod'].includes(n)) o.sku = typeof r[k] === 'string' ? r[k].trim() : r[k];
            else if (['costo', 'costos'].includes(n)) o.costo = r[k];
            else if (n === 'moneda') o.moneda = r[k];
            else if (n === 'margen') o.margen = r[k];
            else if (n === 'precio' || n === 'precioactual') o.precio = r[k];
          }
          return o;
        }).filter(o => o.sku !== undefined && o.sku !== null && String(o.sku).trim() !== '');
        if (!out.length) setMsg({ tipo: 'error', texto: 'No encontré columnas "codigo" y "costo" en la primera hoja.' });
        setFilas(out.length ? out : null);
      } catch { setMsg({ tipo: 'error', texto: 'No se pudo leer el archivo.' }); }
    };
    rd.readAsBinaryString(f);
  }
  function modelo() {
    const ws = XLSX.utils.aoa_to_sheet([['codigo', 'costo', 'margen (opcional)'], ['7.101.002.022', 15000, '']]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Costos');
    XLSX.writeFile(wb, 'modelo-costos.xlsx');
  }
  async function vista() {
    setCargando(true); setMsg(null);
    const { ok, json } = await post({ accion: 'vista_previa', filas, fecha });
    setCargando(false);
    if (!ok) setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); else setPrevia(json);
  }
  async function aplicar() {
    if (!previa || !confirm(`Se van a recalcular ${previa.total} precios a partir de sus costos. Los aumentos anteriores de esos productos dejan de contar. ¿Continuar?`)) return;
    setCargando(true);
    const { ok, json } = await post({ accion: 'aplicar', filas, fecha });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setMsg({ tipo: 'ok', texto: `Listo: ${json.total} precios recalculados (versión ${json.nuevaVersion}).${json.totalErrores ? ` ${json.totalErrores} filas no se aplicaron.` : ''}` });
    setPrevia(null); setFilas(null); setArchivo('');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold pt-4">Precios por costo</h2>
      {msg && <div className={`rounded border p-3 text-sm ${msg.tipo === 'ok' ? 'border-green-300 bg-green-50 text-green-800' : 'border-red-300 bg-red-50 text-red-700'}`}>{msg.texto}</div>}

      <div className="card space-y-3">
        <h3 className="font-semibold">Cómo se calcula</h3>
        <p className="text-sm text-slate-600">
          Precio de lista = costo × margen ÷ (descuentos de abajo) ÷ (1 − descuento máximo por cantidad del grupo del producto).
          El margen se toma del producto (si el archivo lo trae) o de su categoría; si la categoría no tiene, usa el de la categoría madre.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="text-xs font-medium text-slate-500">Descuentos encadenados (factores)</label>
            <input className="input text-sm w-64" value={cadenaTxt} onChange={e => setCadenaTxt(e.target.value)} />
          </div>
          <button className="btn-ghost" onClick={guardarCadena}>Guardar</button>
          <span className="text-xs text-slate-500">0,65 = 35% · 0,9 = 10% · 0,82 = 18%</span>
        </div>
      </div>

      <div className="card space-y-3">
        <h3 className="font-semibold">Margen por categoría</h3>
        <input className="input text-sm" placeholder="Buscar categoría" value={buscar} onChange={e => setBuscar(e.target.value)} />
        <div className="max-h-72 overflow-auto text-sm">
          {lista.map(({ c, et }) => (
            <div key={c.id} className="flex items-center gap-2 py-0.5 border-t border-slate-100">
              <span className="flex-1">{et}</span>
              <input className="input text-sm w-20 text-right" placeholder="—" value={margenes[c.id] ?? ''}
                onChange={e => setMargenes(m => ({ ...m, [c.id]: e.target.value }))} onBlur={() => guardarMargen(c.id)} />
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500">Se guarda al salir del casillero. Vacío = usa el de la categoría madre. Ej: 1,4.</p>
      </div>

      <div className="card space-y-3">
        <h3 className="font-semibold">Cargar costos</h3>
        <p className="text-sm text-slate-600">Excel con columnas <b>codigo</b> y <b>costo</b> (opcional: <b>margen</b> para un producto puntual, o <b>precio</b> actual para que el margen salga de ese precio). Cada precio se recalcula desde el costo y los aumentos anteriores de ese producto dejan de contar.</p>
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".xlsx,.xls,.csv" className="input" onChange={onFile} />
          <button className="text-sm text-brand-600 hover:underline" onClick={modelo}>Descargar modelo</button>
          <div><label className="text-xs text-slate-500 mr-1">Fecha del costo</label><input type="date" className="input text-sm" value={fecha} onChange={e => setFecha(e.target.value)} /></div>
        </div>
        {filas && <p className="text-sm">{archivo}: {filas.length} filas. <button className="btn-ghost ml-2" disabled={cargando} onClick={vista}>{cargando && !previa ? 'Calculando...' : 'Ver vista previa'}</button></p>}

        {previa && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-sm">Se recalculan <b>{previa.total}</b> productos{previa.totalErrores > 0 && <> · <span className="text-amber-700">{previa.totalErrores} filas con problemas (no se aplican)</span></>}.</p>
            {previa.errores.length > 0 && (
              <div className="max-h-32 overflow-auto text-xs bg-amber-50 border border-amber-200 rounded p-2">
                {previa.errores.map((e, i) => <div key={i}><span className="font-mono">{e.sku}</span>: {e.error}</div>)}
              </div>
            )}
            <div className="max-h-64 overflow-auto text-xs border border-slate-200 rounded bg-white">
              <table className="w-full">
                <thead className="text-left text-slate-500 bg-slate-50 sticky top-0"><tr><th className="p-2">Código</th><th className="p-2">Producto</th><th className="p-2 text-right">Costo</th><th className="p-2 text-right">Margen</th><th className="p-2 text-right">Dto. cant.</th><th className="p-2 text-right">Precio actual</th><th className="p-2 text-right">Precio nuevo</th></tr></thead>
                <tbody>
                  {previa.muestra.map(m => (
                    <tr key={m.sku} className="border-t border-slate-100">
                      <td className="p-2 font-mono">{m.sku}</td><td className="p-2">{m.nombre}</td>
                      <td className="p-2 text-right">{fmt(m.costo, m.moneda)}</td><td className="p-2 text-right">{fmtFactor(m.margen)}</td>
                      <td className="p-2 text-right">{m.dto}%</td><td className="p-2 text-right">{fmt(m.antes, m.moneda)}</td><td className="p-2 text-right font-medium">{fmt(m.despues, m.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previa.total > previa.muestra.length && <p className="text-xs text-slate-500">Se muestran los primeros {previa.muestra.length}.</p>}
            <button className="btn-primary" disabled={cargando || previa.total === 0} onClick={aplicar}>{cargando ? 'Aplicando...' : `Aplicar a ${previa.total} productos`}</button>
          </div>
        )}
      </div>
    </div>
  );
}
