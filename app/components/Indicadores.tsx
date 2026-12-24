'use client';
import { useCallback, useEffect, useState } from 'react';
import { fechaCorta, lunesDe, sumarDias, METAS_INICIALES, type Metas } from '@/lib/gestiones';

const hoyLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)} %`);
const num = (n: number | null, d = 0) => (n === null ? '—' : n.toLocaleString('es-AR', { maximumFractionDigits: d }));
const plata = (n: number, mon: string) => n ? `${mon === 'USD' ? 'US$' : '$'} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}` : '';

const KPIS: { k: keyof Metas; nombre: string; detalle: string; esPct: boolean }[] = [
  { k: 'cobertura', nombre: 'Cobertura de ruta', detalle: 'clientes de la ruta visitados en persona esa semana', esPct: true },
  { k: 'gestiones_semana', nombre: 'Gestiones por semana', detalle: 'visitas, llamados, WhatsApp y mails registrados', esPct: false },
  { k: 'contacto', nombre: 'Contacto efectivo', detalle: 'gestiones en las que se habló con el cliente', esPct: true },
  { k: 'interes', nombre: 'Interés → cotización', detalle: 'contactos en los que pidieron cotización', esPct: true },
  { k: 'conversion', nombre: 'Conversión', detalle: 'cotizaciones ganadas sobre las cerradas (ganadas + perdidas)', esPct: true },
  { k: 'seguimiento', nombre: 'Seguimientos a tiempo', detalle: 'cerrados hasta su fecha, sobre los que vencían', esPct: true },
];

function semaforo(v: number | null, meta: number) {
  if (v === null) return 'border-slate-200';
  if (v >= meta) return 'border-green-500 bg-green-50';
  if (v >= meta * 0.8) return 'border-amber-400 bg-amber-50';
  return 'border-red-400 bg-red-50';
}

function periodo(p: string): [string, string] {
  const hoy = hoyLocal();
  if (p === 'semana') return [lunesDe(hoy), hoy];
  if (p === 'mes') return [hoy.slice(0, 8) + '01', hoy];
  if (p === 'mesant') {
    const d = new Date(hoy.slice(0, 8) + '01T12:00:00Z'); d.setUTCDate(0);
    const fin = d.toISOString().slice(0, 10);
    return [fin.slice(0, 8) + '01', fin];
  }
  if (p === '12s') return [sumarDias(lunesDe(hoy), -77), hoy];
  return [sumarDias(lunesDe(hoy), -21), hoy];
}

export default function Indicadores({ vendedores, puedeEditarMetas }: { vendedores?: { id: string; nombre: string }[]; puedeEditarMetas?: boolean }) {
  const [vend, setVend] = useState(vendedores && vendedores.length > 1 ? 'todos' : vendedores?.[0]?.id ?? '');
  const [per, setPer] = useState('4s');
  const [rango, setRango] = useState<[string, string]>(periodo('4s'));
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [editMetas, setEditMetas] = useState<Metas | null>(null);

  const cargar = useCallback(async () => {
    const q = new URLSearchParams({ desde: rango[0], hasta: rango[1] });
    if (vend) q.set('vendedor_id', vend);
    setD(null);
    const r = await fetch('/api/indicadores?' + q.toString());
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setD(j); setError(''); } else setError(j.error ?? String(r.status));
  }, [vend, rango]);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardarMetas() {
    const r = await fetch('/api/indicadores/metas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editMetas) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudieron guardar las metas: ' + (j.error ?? r.status)); return; }
    setEditMetas(null); cargar();
  }

  const t = d?.total;
  const maxSem = Math.max(1, ...(d?.semanas ?? []).map((s: any) => s.gestiones));
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold mr-auto">Indicadores de vendedores</h1>
        {vendedores && vendedores.length > 0 && (
          <select className="input w-auto" value={vend} onChange={e => setVend(e.target.value)}>
            {vendedores.length > 1 && <option value="todos">Todos</option>}
            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
        )}
        <select className="input w-auto" value={per} onChange={e => { setPer(e.target.value); if (e.target.value !== 'otro') setRango(periodo(e.target.value)); }}>
          <option value="semana">Esta semana</option>
          <option value="4s">Últimas 4 semanas</option>
          <option value="mes">Este mes</option>
          <option value="mesant">Mes anterior</option>
          <option value="12s">Últimas 12 semanas</option>
          <option value="otro">Otro período</option>
        </select>
        {per === 'otro' && <>
          <input type="date" className="input w-auto" value={rango[0]} onChange={e => setRango([e.target.value, rango[1]])} />
          <input type="date" className="input w-auto" value={rango[1]} onChange={e => setRango([rango[0], e.target.value])} />
        </>}
      </div>

      {error && <div className="card text-red-600">{error}</div>}
      {!d && !error && <div className="card text-slate-500">Calculando…</div>}
      {d && t && <>
        <p className="text-sm text-slate-500">Del {fechaCorta(d.desde)} al {fechaCorta(d.hasta)} · verde: en la meta · amarillo: desde el 80 % de la meta · rojo: debajo</p>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {KPIS.map(k => {
            const v = t.kpi[k.k] as number | null;
            const meta = d.metas[k.k] as number;
            return (
              <div key={k.k} className={`card border-l-4 ${semaforo(v, meta)}`}>
                <div className="text-xs text-slate-500">{k.nombre}</div>
                <div className="text-2xl font-semibold">{k.esPct ? pct(v) : num(v, 1)}</div>
                <div className="text-xs text-slate-500">meta {k.esPct ? pct(meta) : num(meta)} · {k.detalle}</div>
              </div>
            );
          })}
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div className="card text-sm space-y-1">
            <div className="font-semibold mb-1">Actividad</div>
            <div>{t.gestiones} gestiones: {t.visitas} visitas en persona, {t.distancia} a distancia</div>
            <div>{t.contactos} contactos efectivos · {t.pidio} pidieron cotización · {t.pedidosDirectos} pedidos directos</div>
            <div>Ruta: {t.visitadosRuta} de {t.enRuta} clientes visitados</div>
            <div>Seguimientos: {t.seguimientosATiempo} de {t.seguimientosVencian} cerrados a tiempo</div>
            <div className="pt-1 text-slate-600">Cartera hoy: {t.carteraABalDia} de {t.carteraAB} clientes A y B al día · {t.enfriando} se están enfriando</div>
          </div>
          <div className="card text-sm space-y-1">
            <div className="font-semibold mb-1">Cotizaciones y pedidos desde la lista</div>
            <div>{t.cotizaciones} cotizaciones {[plata(t.cotizadoARS, 'ARS'), plata(t.cotizadoUSD, 'USD')].filter(Boolean).join(' + ')}</div>
            <div>{t.ganadas} ganadas · {t.perdidas} perdidas · {t.abiertas} abiertas</div>
            <div>{t.pedidos} pedidos {[plata(t.pedidoARS, 'ARS'), plata(t.pedidoUSD, 'USD')].filter(Boolean).join(' + ')}</div>
            <div>Días promedio de cotización a ganada: {t.diasCierre === null ? '—' : num(t.diasCierre, 1)}</div>
            {Object.keys(t.motivos).length > 0 && (
              <div className="pt-1">
                <div className="text-xs text-slate-500">Motivos de las perdidas</div>
                {Object.entries(t.motivos).sort((a: any, b: any) => b[1] - a[1]).map(([m, n]: any) => (
                  <div key={m} className="flex items-center gap-2 text-xs">
                    <div className="h-2 bg-red-300 rounded" style={{ width: `${Math.max(6, (n / t.perdidas) * 160)}px` }} />{m} ({n})
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {d.porVendedor.length > 0 && (
          <div className="card p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 text-left">
                <tr><th className="px-3 py-2">Vendedor</th>{KPIS.map(k => <th key={k.k} className="px-3 py-2 text-right">{k.nombre}</th>)}</tr>
              </thead>
              <tbody>
                {d.porVendedor.map((v: any) => (
                  <tr key={v.id} className="border-t">
                    <td className="px-3 py-2 font-medium">{v.nombre}</td>
                    {KPIS.map(k => {
                      const x = v.kpi[k.k];
                      const m = d.metas[k.k];
                      const c = x === null ? '' : x >= m ? 'text-green-700' : x >= m * 0.8 ? 'text-amber-700' : 'text-red-700';
                      return <td key={k.k} className={`px-3 py-2 text-right ${c}`}>{k.esPct ? pct(x) : num(x, 1)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="card p-0 overflow-x-auto">
          <div className="px-4 py-2 font-semibold text-sm">Evolución semanal</div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 text-left">
              <tr><th className="px-3 py-2">Semana</th><th className="px-3 py-2">Ruta</th><th className="px-3 py-2">Gestiones</th><th className="px-3 py-2 text-right">Visitas</th><th className="px-3 py-2 text-right">Contactos</th><th className="px-3 py-2 text-right">Pidieron cotización</th></tr>
            </thead>
            <tbody>
              {d.semanas.map((s: any) => (
                <tr key={s.semana} className="border-t">
                  <td className="px-3 py-1.5 whitespace-nowrap">{fechaCorta(s.semana)}</td>
                  <td className="px-3 py-1.5 text-xs text-slate-600">{s.zonas.join(' + ') || '—'}</td>
                  <td className="px-3 py-1.5"><div className="flex items-center gap-2"><div className="h-2.5 bg-brand/70 rounded" style={{ width: `${(s.gestiones / maxSem) * 140}px` }} />{s.gestiones}</div></td>
                  <td className="px-3 py-1.5 text-right">{s.visitas}</td>
                  <td className="px-3 py-1.5 text-right">{s.contactos}</td>
                  <td className="px-3 py-1.5 text-right">{s.pidio}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {puedeEditarMetas && (
          <div className="card space-y-2">
            <div className="flex justify-between items-center">
              <div className="font-semibold text-sm">Metas</div>
              {!editMetas && <button className="text-sm text-brand hover:underline" onClick={() => setEditMetas(d.metas)}>Editar</button>}
            </div>
            {editMetas ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {KPIS.map(k => (
                    <label key={k.k} className="text-xs text-slate-500">{k.nombre} {k.esPct ? '(%)' : ''}
                      <input type="number" className="input" min={0} step={k.esPct ? 1 : 0.5}
                        value={k.esPct ? Math.round(editMetas[k.k] * 100) : editMetas[k.k]}
                        onChange={e => setEditMetas({ ...editMetas, [k.k]: k.esPct ? Number(e.target.value) / 100 : Number(e.target.value) })} />
                    </label>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <button className="btn-ghost" onClick={() => setEditMetas({ ...METAS_INICIALES })}>Volver a las del SGC</button>
                  <button className="btn-ghost" onClick={() => setEditMetas(null)}>Cancelar</button>
                  <button className="btn-primary" onClick={guardarMetas}>Guardar metas</button>
                </div>
              </>
            ) : <p className="text-xs text-slate-500">{KPIS.map(k => `${k.nombre}: ${k.esPct ? pct(d.metas[k.k]) : num(d.metas[k.k])}`).join(' · ')}</p>}
          </div>
        )}
      </>}
    </div>
  );
}
