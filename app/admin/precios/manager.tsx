'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fmtFactor, pctDeFactor, parseFactor, parseCodigos, etiquetasCategorias } from '@/lib/precios';

type Categoria = { id: string; nombre: string; parent_id: string | null };
type Aumento = { id: string; fecha: string; factor: number; nota: string | null; alcance_texto: string | null; productos_afectados: number; revertido_at: string | null };
type Previa = {
  alcance: string; factor: number; total: number; sinPrecio: number; pesos: number; dolares: number; noEncontrados: string[];
  muestra: { sku: string; nombre: string; moneda: string; antes: number; despues: number }[];
};

const fmt = (n: number, m = 'ARS') => (m === 'USD' ? 'USD ' : '$ ') + n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtFecha = (f: string) => f.split('-').reverse().join('/');

async function post(body: any) {
  const r = await fetch('/api/precios/aumentos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, json: j };
}

export default function PreciosManager({ categorias, aumentos }: { categorias: Categoria[]; aumentos: Aumento[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [modo, setModo] = useState<'categorias' | 'codigos'>('categorias');
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [buscar, setBuscar] = useState('');
  const [codigosTxt, setCodigosTxt] = useState('');
  const [moneda, setMoneda] = useState('');
  const [factorTxt, setFactorTxt] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [nota, setNota] = useState('');
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [cargando, setCargando] = useState(false);

  const factor = parseFactor(factorTxt);
  const factorOk = Number.isFinite(factor) && factor >= 0.1 && factor <= 10;
  const etiquetas = useMemo(() => etiquetasCategorias(categorias), [categorias]);

  // Categorías en orden de árbol, con su profundidad
  const arbol = useMemo(() => {
    const ids = new Set(categorias.map(c => c.id));
    const hijos = new Map<string | null, Categoria[]>();
    for (const c of categorias) {
      const k = c.parent_id && ids.has(c.parent_id) ? c.parent_id : null;
      hijos.set(k, [...(hijos.get(k) ?? []), c]);
    }
    const out: { c: Categoria; nivel: number }[] = [];
    const rec = (padre: string | null, nivel: number) => {
      for (const c of (hijos.get(padre) ?? []).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))) {
        out.push({ c, nivel });
        rec(c.id, nivel + 1);
      }
    };
    rec(null, 0);
    return out;
  }, [categorias]);
  const visibles = buscar.trim()
    ? arbol.filter(x => (etiquetas.get(x.c.id) ?? x.c.nombre).toLowerCase().includes(buscar.trim().toLowerCase()))
    : arbol;

  const alcanceListo = modo === 'categorias' ? elegidas.size > 0 : parseCodigos(codigosTxt).length > 0;
  const cuerpo = () => ({
    categoria_ids: modo === 'categorias' ? [...elegidas] : [],
    skus: modo === 'codigos' ? parseCodigos(codigosTxt) : [],
    moneda, factor, fecha, nota,
  });

  function alternar(id: string) {
    setElegidas(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
    setPrevia(null);
  }

  async function vistaPrevia() {
    setCargando(true); setMsg(null); setPrevia(null);
    const { ok, json } = await post({ accion: 'vista_previa', ...cuerpo() });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setPrevia(json);
  }
  async function aplicar() {
    if (!previa) return;
    if (!confirm(`Se va a aplicar ×${fmtFactor(previa.factor)} a ${previa.total} productos (${previa.alcance}). ¿Continuar?`)) return;
    setCargando(true);
    const { ok, json } = await post({ accion: 'aplicar', ...cuerpo() });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setMsg({ tipo: 'ok', texto: `Aumento aplicado a ${json.total} productos. Nueva versión de lista: ${json.nuevaVersion}.` });
    setPrevia(null); setFactorTxt(''); setNota(''); setElegidas(new Set()); setCodigosTxt('');
    router.refresh();
  }
  async function revertir(a: Aumento) {
    if (!confirm(`Se van a devolver los precios anteriores de este aumento (${a.nota === 'costos' ? 'carga de costos' : '×' + fmtFactor(a.factor)}, ${a.productos_afectados} productos). Los productos cuyo precio cambió después no se tocan. ¿Continuar?`)) return;
    setCargando(true);
    const { ok, json } = await post({ accion: 'revertir', aumento_id: a.id });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setMsg({ tipo: 'ok', texto: `Revertido: ${json.revertidos} productos${json.omitidos ? ` (${json.omitidos} no se tocaron porque su precio cambió después)` : ''}.` });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`rounded border p-3 text-sm ${msg.tipo === 'ok' ? 'border-green-300 bg-green-50 text-green-800' : 'border-red-300 bg-red-50 text-red-700'}`}>{msg.texto}</div>
      )}

      <div className="card space-y-4">
        <h2 className="font-semibold">Aplicar un aumento</h2>

        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="radio" checked={modo === 'categorias'} onChange={() => { setModo('categorias'); setPrevia(null); }} /> Por categorías</label>
          <label className="flex items-center gap-1"><input type="radio" checked={modo === 'codigos'} onChange={() => { setModo('codigos'); setPrevia(null); }} /> Por códigos</label>
        </div>

        {modo === 'categorias' ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input className="input text-sm" placeholder="Buscar categoría" value={buscar} onChange={e => setBuscar(e.target.value)} />
              <span className="text-xs text-slate-500">
                {elegidas.size === 0 ? 'Tildá una o varias. Una categoría incluye sus subcategorías.' : `${elegidas.size} elegida(s)`}
              </span>
              {elegidas.size > 0 && <button className="text-xs text-slate-500 hover:underline" onClick={() => { setElegidas(new Set()); setPrevia(null); }}>Quitar todas</button>}
            </div>
            <div className="max-h-72 overflow-auto border border-slate-200 rounded p-2 text-sm">
              {visibles.map(({ c, nivel }) => (
                <label key={c.id} className="flex items-center gap-2 py-0.5 cursor-pointer" style={{ paddingLeft: buscar.trim() ? 0 : nivel * 18 }}>
                  <input type="checkbox" checked={elegidas.has(c.id)} onChange={() => alternar(c.id)} />
                  <span>{buscar.trim() ? etiquetas.get(c.id) : c.nombre}</span>
                </label>
              ))}
              {visibles.length === 0 && <div className="text-slate-400 p-2">No hay categorías que coincidan.</div>}
            </div>
          </div>
        ) : (
          <div>
            <textarea className="input text-sm font-mono h-28" placeholder="Pegá los códigos, uno por renglón o separados por coma (ej: 7.101.002.022)" value={codigosTxt} onChange={e => { setCodigosTxt(e.target.value); setPrevia(null); }} />
            <div className="text-xs text-slate-500">{parseCodigos(codigosTxt).length} código(s)</div>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Productos en</label>
            <select className="input text-sm" value={moneda} onChange={e => { setMoneda(e.target.value); setPrevia(null); }}>
              <option value="">Pesos y dólares</option>
              <option value="ARS">Solo pesos</option>
              <option value="USD">Solo dólares</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Factor</label>
            <input className="input text-sm w-28" placeholder="1,06" value={factorTxt} onChange={e => { setFactorTxt(e.target.value); setPrevia(null); }} />
            <div className="text-xs text-slate-500 h-4">{factorOk ? `${pctDeFactor(factor) >= 0 ? '+' : ''}${String(pctDeFactor(factor)).replace('.', ',')}%` : ''}</div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Fecha</label>
            <input type="date" className="input text-sm" value={fecha} onChange={e => { setFecha(e.target.value); setPrevia(null); }} />
          </div>
          <div className="flex-1 min-w-[10rem]">
            <label className="text-xs font-medium text-slate-500">Nota (opcional)</label>
            <input className="input text-sm" value={nota} onChange={e => setNota(e.target.value)} />
          </div>
          <button className="btn-ghost" disabled={!alcanceListo || !factorOk || cargando} onClick={vistaPrevia}>{cargando && !previa ? 'Calculando...' : 'Ver vista previa'}</button>
        </div>

        {previa && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-sm">
              Se actualizan <b>{previa.total}</b> productos ({previa.pesos} en pesos, {previa.dolares} en dólares)
              {previa.sinPrecio > 0 && <> · {previa.sinPrecio} sin precio (consultar) no se tocan</>}.
            </p>
            {previa.noEncontrados.length > 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                Códigos que no existen en la lista: {previa.noEncontrados.join(', ')}
              </p>
            )}
            <div className="max-h-52 overflow-auto text-xs border border-slate-200 rounded bg-white">
              <table className="w-full">
                <thead className="text-left text-slate-500 bg-slate-50 sticky top-0"><tr><th className="p-2">Código</th><th className="p-2">Producto</th><th className="p-2 text-right">Antes</th><th className="p-2 text-right">Después</th></tr></thead>
                <tbody>
                  {previa.muestra.map(m => (
                    <tr key={m.sku} className="border-t border-slate-100">
                      <td className="p-2 font-mono">{m.sku}</td><td className="p-2">{m.nombre}</td>
                      <td className="p-2 text-right">{fmt(m.antes, m.moneda)}</td><td className="p-2 text-right">{fmt(m.despues, m.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn-primary" disabled={cargando || previa.total === 0} onClick={aplicar}>{cargando ? 'Aplicando...' : `Aplicar ×${fmtFactor(previa.factor)} a ${previa.total} productos`}</button>
          </div>
        )}
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">Aumentos aplicados</h2>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500 sticky top-0 bg-white"><tr><th className="py-2">Fecha</th><th>Alcance</th><th className="text-right">Factor</th><th className="text-right">Productos</th><th>Nota</th><th></th></tr></thead>
            <tbody>
              {aumentos.map(a => (
                <tr key={a.id} className={`border-t border-slate-100 ${a.revertido_at ? 'text-slate-400' : ''}`}>
                  <td className="py-1.5 whitespace-nowrap">{fmtFecha(a.fecha)}</td>
                  <td className="text-xs max-w-md">{a.alcance_texto ?? ''}</td>
                  <td className="text-right">{a.nota === 'costos' ? 'costos' : `×${fmtFactor(a.factor)}`}</td>
                  <td className="text-right">{a.productos_afectados}</td>
                  <td className="text-xs">{a.nota === 'costos' ? '' : a.nota ?? ''}</td>
                  <td className="text-right">{a.revertido_at ? <span className="text-xs">revertido</span> : <button className="text-red-600 hover:underline text-xs" disabled={cargando} onClick={() => revertir(a)}>Revertir</button>}</td>
                </tr>
              ))}
              {aumentos.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">Todavía no se aplicó ningún aumento.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
