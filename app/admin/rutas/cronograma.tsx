'use client';
import { useCallback, useEffect, useState } from 'react';
import { fechaCorta, lunesDe, sumarDias } from '@/lib/gestiones';

const hoyLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const SEMANAS_ATRAS = 2, SEMANAS_ADELANTE = 12;

export default function CronogramaRutas({ vendedores }: { vendedores: { id: string; nombre: string }[] }) {
  const [vend, setVend] = useState(vendedores[0]?.id ?? '');
  const [desde, setDesde] = useState(sumarDias(lunesDe(hoyLocal()), -7 * SEMANAS_ATRAS));
  const [rutas, setRutas] = useState<Record<string, string[]>>({});
  const [zonas, setZonas] = useState<{ zona: string; clientes: number }[]>([]);
  const [guardando, setGuardando] = useState<string | null>(null);
  const semanas = Array.from({ length: SEMANAS_ATRAS + SEMANAS_ADELANTE }, (_, i) => sumarDias(desde, 7 * i));
  const hasta = semanas[semanas.length - 1];
  const estaSemana = lunesDe(hoyLocal());

  const cargar = useCallback(async () => {
    if (!vend) return;
    const r = await fetch(`/api/rutas?vendedor_id=${vend}&desde=${desde}&hasta=${hasta}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudo cargar: ' + (j.error ?? r.status)); return; }
    setRutas(Object.fromEntries((j.rutas ?? []).map((x: any) => [x.semana_desde, x.zonas])));
    setZonas(j.zonas ?? []);
  }, [vend, desde, hasta]);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardar(semana: string, zs: string[]) {
    setGuardando(semana);
    const r = await fetch('/api/rutas', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendedor_id: vend, semana_desde: semana, zonas: zs }) });
    const j = await r.json().catch(() => ({}));
    setGuardando(null);
    if (!r.ok) { alert('No se pudo guardar: ' + (j.error ?? r.status)); return; }
    setRutas(x => { const n = { ...x }; if (zs.length) n[semana] = zs; else delete n[semana]; return n; });
  }

  function alternar(semana: string, zona: string) {
    const act = rutas[semana] ?? [];
    guardar(semana, act.includes(zona) ? act.filter(z => z !== zona) : [...act, zona]);
  }

  // Completa las semanas futuras vacías siguiendo el orden de las zonas, a partir de la última semana definida
  async function completarRotacion() {
    const orden = zonas.map(z => z.zona);
    if (orden.length === 0) return;
    const definidas = semanas.filter(s => rutas[s]?.length);
    const ult = definidas.length ? rutas[definidas[definidas.length - 1]] : null;
    let i = ult ? (orden.indexOf(ult[ult.length - 1]) + 1) % orden.length : 0;
    const vacias = semanas.filter(s => s >= estaSemana && !(rutas[s]?.length) && (!definidas.length || s > definidas[definidas.length - 1]));
    if (vacias.length === 0) { alert('No hay semanas vacías después de la última definida.'); return; }
    if (!confirm(`Se van a completar ${vacias.length} semanas, una zona por semana, en este orden: ${orden.join(', ')}. ¿Seguir?`)) return;
    for (const s of vacias) { await guardar(s, [orden[i]]); i = (i + 1) % orden.length; }
  }

  if (vendedores.length === 0) return <p className="text-slate-500">No hay vendedores de Hydrom con clientes en la cartera.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold">Rutas semanales</h1>
        <select className="input w-auto ml-auto" value={vend} onChange={e => setVend(e.target.value)}>
          {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
        </select>
      </div>
      <p className="text-sm text-slate-500">
        Elegí la zona (o las zonas) que recorre cada semana. Los clientes de esas zonas aparecen en "Mi semana" del vendedor;
        los que no visite quedan la semana siguiente para contactarlos por teléfono o mail.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <button className="btn-ghost border text-sm" onClick={() => setDesde(sumarDias(desde, -28))}>← 4 semanas</button>
        <button className="btn-ghost border text-sm" onClick={() => setDesde(sumarDias(desde, 28))}>4 semanas →</button>
        <button className="btn-ghost border text-sm ml-auto" onClick={completarRotacion}>Completar con rotación</button>
      </div>
      <div className="card p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 text-left">
            <tr><th className="px-3 py-2">Semana</th><th className="px-3 py-2">Zonas ({zonas.length})</th></tr>
          </thead>
          <tbody>
            {semanas.map(s => (
              <tr key={s} className={`border-t ${s === estaSemana ? 'bg-blue-50' : s < estaSemana ? 'opacity-60' : ''}`}>
                <td className="px-3 py-2 whitespace-nowrap align-top">
                  {fechaCorta(s)} al {fechaCorta(sumarDias(s, 4))}
                  {s === estaSemana && <div className="text-xs text-brand">Esta semana</div>}
                  {guardando === s && <div className="text-xs text-slate-400">Guardando…</div>}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1.5">
                    {zonas.map(z => {
                      const on = (rutas[s] ?? []).includes(z.zona);
                      return (
                        <button key={z.zona} onClick={() => alternar(s, z.zona)} disabled={guardando === s}
                          className={`px-2 py-1 rounded border text-xs ${on ? 'bg-brand text-white border-brand' : 'bg-white text-slate-600'}`}>
                          {z.zona} <span className={on ? 'text-white/70' : 'text-slate-400'}>({z.clientes})</span>
                        </button>
                      );
                    })}
                    {(rutas[s] ?? []).filter(z => !zonas.some(x => x.zona === z)).map(z => (
                      <button key={z} onClick={() => alternar(s, z)} className="px-2 py-1 rounded border text-xs bg-amber-100 text-amber-800" title="Zona sin clientes activos">{z}</button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
