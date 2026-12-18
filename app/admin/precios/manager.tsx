'use client';
import { Fragment, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fmtFactor, pctDeFactor, parseFactor } from '@/lib/precios';

type Grupo = { id: string; nombre: string };
type Aumento = { id: string; grupo_id: string; fecha: string; factor: number; nota: string | null; productos_afectados: number; revertido_at: string | null; created_at: string };
type Categoria = { id: string; nombre: string; parent_id: string | null; grupo_aumento_id: string | null; grupo_aumento_usd_id: string | null };
type Previa = {
  grupo: string; factor: number; total: number; sinPrecio: number; pesos: number; dolares: number;
  muestra: { sku: string; nombre: string; moneda: string; antes: number; despues: number }[];
};

const fmt = (n: number, m = 'ARS') => (m === 'USD' ? 'USD ' : '$ ') + n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtFecha = (f: string) => f.split('-').reverse().join('/');

async function post(url: string, body: any) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, json: j };
}

export default function PreciosManager({ grupos, aumentos, categorias, cuenta, sinGrupo }: {
  grupos: Grupo[]; aumentos: Aumento[]; categorias: Categoria[]; cuenta: Record<string, number>; sinGrupo: number;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [nuevo, setNuevo] = useState('');
  const [aplicando, setAplicando] = useState<string | null>(null); // id del grupo con el formulario abierto
  const [factorTxt, setFactorTxt] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [nota, setNota] = useState('');
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [cargando, setCargando] = useState(false);
  const [filtro, setFiltro] = useState('');

  const nombreGrupo = (id: string | null) => grupos.find(g => g.id === id)?.nombre ?? '';
  const ultimos = (gid: string) => aumentos.filter(a => a.grupo_id === gid && !a.revertido_at).slice(0, 3);
  const factor = parseFactor(factorTxt);
  const factorOk = Number.isFinite(factor) && factor >= 0.1 && factor <= 10;

  function abrir(g: Grupo) {
    setAplicando(aplicando === g.id ? null : g.id);
    setFactorTxt(''); setNota(''); setPrevia(null); setMsg(null);
  }

  async function vistaPrevia(gid: string) {
    setCargando(true); setMsg(null); setPrevia(null);
    const { ok, json } = await post('/api/precios/aumentos', { accion: 'vista_previa', grupo_id: gid, factor, fecha, nota });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setPrevia(json);
  }
  async function aplicar(gid: string) {
    if (!previa) return;
    if (!confirm(`Se va a aplicar ×${fmtFactor(previa.factor)} a ${previa.total} productos del grupo ${previa.grupo}. ¿Continuar?`)) return;
    setCargando(true);
    const { ok, json } = await post('/api/precios/aumentos', { accion: 'aplicar', grupo_id: gid, factor, fecha, nota });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setMsg({ tipo: 'ok', texto: `Aumento aplicado a ${json.total} productos. Nueva versión de lista: ${json.nuevaVersion}.` });
    setAplicando(null); setPrevia(null);
    router.refresh();
  }
  async function revertir(a: Aumento) {
    if (!confirm(`Se van a devolver los precios anteriores de este aumento (×${fmtFactor(a.factor)}, ${a.productos_afectados} productos). Los productos cuyo precio cambió después no se tocan. ¿Continuar?`)) return;
    setCargando(true);
    const { ok, json } = await post('/api/precios/aumentos', { accion: 'revertir', aumento_id: a.id });
    setCargando(false);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return; }
    setMsg({ tipo: 'ok', texto: `Revertido: ${json.revertidos} productos${json.omitidos ? ` (${json.omitidos} no se tocaron porque su precio cambió después)` : ''}.` });
    router.refresh();
  }
  async function grupoAccion(body: any, okTexto?: string) {
    const { ok, json } = await post('/api/precios/grupos', body);
    if (!ok) { setMsg({ tipo: 'error', texto: json.error ?? 'Error' }); return false; }
    if (okTexto) setMsg({ tipo: 'ok', texto: okTexto });
    router.refresh();
    return true;
  }

  // Categorías en orden de árbol, con su profundidad
  const arbol = useMemo(() => {
    const hijos = new Map<string | null, Categoria[]>();
    for (const c of categorias) {
      const k = c.parent_id && categorias.some(x => x.id === c.parent_id) ? c.parent_id : null;
      hijos.set(k, [...(hijos.get(k) ?? []), c]);
    }
    const out: { c: Categoria; nivel: number; hereda: string; heredaUsd: string }[] = [];
    const rec = (padre: string | null, nivel: number, hp: string, hpu: string) => {
      for (const c of (hijos.get(padre) ?? []).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))) {
        const mio = c.grupo_aumento_id ? nombreGrupo(c.grupo_aumento_id) : hp;
        const mioU = c.grupo_aumento_usd_id ? nombreGrupo(c.grupo_aumento_usd_id) : hpu;
        out.push({ c, nivel, hereda: hp, heredaUsd: hpu });
        rec(c.id, nivel + 1, mio, mioU);
      }
    };
    rec(null, 0, '', '');
    return out;
  }, [categorias, grupos]);
  const arbolVisible = filtro.trim()
    ? arbol.filter(x => x.c.nombre.toLowerCase().includes(filtro.trim().toLowerCase()))
    : arbol;

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`rounded border p-3 text-sm ${msg.tipo === 'ok' ? 'border-green-300 bg-green-50 text-green-800' : 'border-red-300 bg-red-50 text-red-700'}`}>{msg.texto}</div>
      )}

      {/* ===== Grupos y aumentos ===== */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Grupos de aumento</h2>
          <div className="flex gap-2">
            <input className="input text-sm" placeholder="Nuevo grupo (ej: 08A BG1A)" value={nuevo} onChange={e => setNuevo(e.target.value)} />
            <button className="btn-primary" disabled={!nuevo.trim()} onClick={async () => { if (await grupoAccion({ accion: 'crear', nombre: nuevo }, 'Grupo creado.')) setNuevo(''); }}>Crear</button>
          </div>
        </div>
        {sinGrupo > 0 && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
            {sinGrupo} productos todavía no tienen grupo de aumento (no se modifican al aplicar aumentos). Asignalos más abajo, por categoría.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr><th className="py-2">Grupo</th><th className="text-right">Productos</th><th>Últimos aumentos</th><th></th></tr>
            </thead>
            <tbody>
              {grupos.map(g => (
                <Fragment key={g.id}>
                  <tr className="border-t border-slate-100">
                    <td className="py-2 font-medium">{g.nombre}</td>
                    <td className="text-right">{cuenta[g.id] ?? 0}</td>
                    <td className="text-xs text-slate-600">
                      {ultimos(g.id).length === 0 ? '—' : ultimos(g.id).map(a => `${fmtFecha(a.fecha)} ×${fmtFactor(a.factor)}`).join(' · ')}
                    </td>
                    <td className="text-right whitespace-nowrap space-x-2">
                      <button className="text-brand hover:underline" onClick={() => abrir(g)}>{aplicando === g.id ? 'Cerrar' : 'Aplicar aumento'}</button>
                      <button className="text-slate-500 hover:underline" onClick={() => { const n = prompt('Nuevo nombre del grupo', g.nombre); if (n && n.trim() && n.trim() !== g.nombre) grupoAccion({ accion: 'renombrar', id: g.id, nombre: n }, 'Grupo renombrado.'); }}>Renombrar</button>
                      <button className="text-red-600 hover:underline" onClick={() => { if (confirm(`¿Eliminar el grupo ${g.nombre}?`)) grupoAccion({ accion: 'eliminar', id: g.id }, 'Grupo eliminado.'); }}>Eliminar</button>
                    </td>
                  </tr>
                  {aplicando === g.id && (
                    <tr className="bg-slate-50">
                      <td colSpan={4} className="p-3 space-y-3">
                        <div className="flex flex-wrap items-end gap-3">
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
                          <button className="btn-ghost" disabled={!factorOk || cargando} onClick={() => vistaPrevia(g.id)}>{cargando && !previa ? 'Calculando...' : 'Ver vista previa'}</button>
                        </div>
                        {previa && (
                          <div className="space-y-2">
                            <p className="text-sm">
                              Se actualizan <b>{previa.total}</b> productos ({previa.pesos} en pesos, {previa.dolares} en dólares)
                              {previa.sinPrecio > 0 && <> · {previa.sinPrecio} sin precio (consultar) no se tocan</>}.
                            </p>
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
                            <button className="btn-primary" disabled={cargando || previa.total === 0} onClick={() => aplicar(g.id)}>{cargando ? 'Aplicando...' : `Aplicar ×${fmtFactor(previa.factor)} a ${previa.total} productos`}</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {grupos.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">Todavía no hay grupos.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Aumentos aplicados ===== */}
      <div className="card space-y-2">
        <h2 className="font-semibold">Aumentos aplicados</h2>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500 sticky top-0 bg-white"><tr><th className="py-2">Fecha</th><th>Grupo</th><th className="text-right">Factor</th><th className="text-right">Productos</th><th>Nota</th><th></th></tr></thead>
            <tbody>
              {aumentos.slice(0, 60).map(a => (
                <tr key={a.id} className={`border-t border-slate-100 ${a.revertido_at ? 'text-slate-400' : ''}`}>
                  <td className="py-1.5">{fmtFecha(a.fecha)}</td>
                  <td>{nombreGrupo(a.grupo_id)}</td>
                  <td className="text-right">×{fmtFactor(a.factor)}</td>
                  <td className="text-right">{a.productos_afectados}</td>
                  <td className="text-xs">{a.nota ?? ''}</td>
                  <td className="text-right">{a.revertido_at ? <span className="text-xs">revertido</span> : <button className="text-red-600 hover:underline text-xs" disabled={cargando} onClick={() => revertir(a)}>Revertir</button>}</td>
                </tr>
              ))}
              {aumentos.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">Todavía no se aplicó ningún aumento.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== Asignación por categoría ===== */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Grupo de cada categoría</h2>
          <input className="input text-sm" placeholder="Buscar categoría" value={filtro} onChange={e => setFiltro(e.target.value)} />
        </div>
        <p className="text-xs text-slate-500">
          Las subcategorías heredan el grupo de su categoría madre; elegí uno solo si necesitan otro. Los productos en dólares usan el grupo de la columna "Dólares".
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Categoría</th><th>Grupo (pesos)</th><th>Grupo (dólares)</th></tr></thead>
            <tbody>
              {arbolVisible.map(({ c, nivel, hereda, heredaUsd }) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="py-1.5" style={{ paddingLeft: filtro.trim() ? 0 : nivel * 18 }}>{c.nombre}</td>
                  <td><SelectGrupo grupos={grupos} valor={c.grupo_aumento_id} vacio={hereda ? `(hereda: ${hereda})` : '(sin grupo)'} onChange={v => grupoAccion({ accion: 'categoria', categoria_id: c.id, grupo_id: v, usd: false })} /></td>
                  <td><SelectGrupo grupos={grupos} valor={c.grupo_aumento_usd_id} vacio={heredaUsd ? `(hereda: ${heredaUsd})` : '(sin grupo)'} onChange={v => grupoAccion({ accion: 'categoria', categoria_id: c.id, grupo_id: v, usd: true })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SelectGrupo({ grupos, valor, vacio, onChange }: { grupos: Grupo[]; valor: string | null; vacio: string; onChange: (v: string | null) => void }) {
  return (
    <select className="input text-sm" value={valor ?? ''} onChange={e => onChange(e.target.value || null)}>
      <option value="">{vacio}</option>
      {grupos.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}
    </select>
  );
}
