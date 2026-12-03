'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { despieceBombaG1A } from '@/lib/despiece-g1a';
import { CAUDALES_G1A, COMBINACIONES_G1, codigoDeComponentes, codigoConfiguradorBomba, skuBombaG1A } from '@/lib/bombas-g1';

type Reg = { sku: string; codigo: string | null; nota: string | null };
const uniq = (xs: string[]) => Array.from(new Set(xs)).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

export default function CodificadorBombas({ registro }: { registro: Reg[] }) {
  const router = useRouter();
  const [giro, setGiro] = useState('D');
  const [c, setC] = useState({ eng: '', toma: '', cuerpo: '', tapa: '' });
  const [caudal, setCaudal] = useState('22');
  const [nota, setNota] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const up = (k: keyof typeof c, v: string) => setC({ ...c, [k]: v.toUpperCase().replace(/\s/g, '') });
  const completo = !!(c.eng && c.toma && c.cuerpo && c.tapa);
  const comb = completo ? codigoDeComponentes(c.eng, c.toma, c.cuerpo, c.tapa) : undefined;
  const codigo = completo ? codigoConfiguradorBomba(giro, caudal, c.eng, c.toma, c.cuerpo, c.tapa) : '';
  const existente = useMemo(() => registro.find(r => r.codigo === codigo)?.sku ?? null, [registro, codigo]);
  const sku = comb ? skuBombaG1A(giro, comb, caudal) : null;
  const despiece = completo ? despieceBombaG1A(c.eng, c.toma, c.cuerpo, c.tapa, caudal) : [];
  const copiarDespiece = () => navigator.clipboard?.writeText(despiece.map(p => `${p.codigo}\t${p.descripcion}\t1`).join('\n'));

  async function reservar() {
    setBusy(true); setMsg(null);
    const res = await fetch('/api/codificador/bomba', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ giro, ...c, caudal, nota }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, t: j.error ?? 'Error' });
    setMsg({ ok: true, t: `Reservado ${j.sku}${j.combinacion_nueva ? ` (combinación nueva ${j.combinacion})` : ''}` });
    setNota(''); router.refresh();
  }

  const campos: [keyof typeof c, string, number][] = [['eng', 'Engranaje', 1], ['toma', 'Toma', 2], ['cuerpo', 'Cuerpo', 3], ['tapa', 'Tapa', 4]];
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h2 className="font-semibold">Bombas G1A (7.10x.combinación.caudal)</h2>
        <p className="text-xs text-slate-500">
          Si la combinación de engranaje, toma, cuerpo y tapa existe en la tabla de Ingeniería (hasta la 557) se usa su código.
          Si no existe, se crea la siguiente combinación (558 en adelante).
        </p>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          <div><label className="text-xs">Giro</label>
            <select className="input" value={giro} onChange={e => setGiro(e.target.value)}><option value="D">Derecha (7.101)</option><option value="I">Izquierda (7.102)</option></select></div>
          <div><label className="text-xs">Caudal (l/min)</label>
            <select className="input" value={caudal} onChange={e => setCaudal(e.target.value)}>{CAUDALES_G1A.map(x => <option key={x}>{x}</option>)}</select></div>
          {campos.map(([k, label, i]) => (
            <div key={k}><label className="text-xs">{label}</label>
              <input className="input font-mono" list={'dl-' + k} value={c[k]} onChange={e => up(k, e.target.value)} />
              <datalist id={'dl-' + k}>{uniq(COMBINACIONES_G1.map(x => x[i])).map(v => <option key={v} value={v} />)}</datalist></div>
          ))}
        </div>
        <input className="input" placeholder="Nota (opcional)" value={nota} onChange={e => setNota(e.target.value)} />
        {completo && (
          <div className="space-y-1">
            <div className="text-xs text-slate-500">Código para el configurador</div>
            <div className="font-mono bg-slate-100 p-2 rounded break-all">{codigo}</div>
            <div className="text-xs text-slate-500">SKU</div>
            <div className="text-xl font-mono font-bold text-brand">
              {existente ?? sku ?? '7.10x.NNN.' + caudal.padStart(3, '0')}{' '}
              {existente ? <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full align-middle">ya reservado</span>
                : comb ? <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full align-middle">combinación {comb} (oficial)</span>
                : <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full align-middle">combinación nueva: el número se asigna al reservar</span>}
            </div>
            {!existente && <button className="btn-primary" disabled={busy} onClick={reservar}>{busy ? 'Reservando...' : 'Reservar este SKU'}</button>}
          </div>
        )}
        {completo && (
          <div className="space-y-1 border-t border-slate-200 pt-2">
            <div className="flex justify-between items-center">
              <div className="text-xs text-slate-500">Despiece (estructura en Bejerman)</div>
              <button className="text-xs underline text-brand" onClick={copiarDespiece}>Copiar</button>
            </div>
            <table className="w-full text-sm"><tbody>
              {despiece.map((p, i) => (
                <tr key={i} className="border-t border-slate-100 align-top">
                  <td className="py-1 text-xs w-20">{p.rol}</td>
                  <td className="font-mono text-xs w-44">{p.codigo}</td>
                  <td className="text-xs">{p.descripcion}{p.aviso && <div className="text-amber-700">⚠ {p.aviso}</div>}</td>
                </tr>
              ))}
              <tr className="border-t border-slate-100"><td className="py-1 text-xs">Producto</td><td className="font-mono text-xs">{existente ?? sku ?? '—'}</td><td className="text-xs">BG1A {giro} {caudal} {c.eng}{c.toma}{c.cuerpo}{c.tapa}</td></tr>
            </tbody></table>
          </div>
        )}
        {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.t}</p>}
      </div>
      {registro.length > 0 && (
        <div className="card">
          <h3 className="font-semibold text-sm mb-1">Reservas de bombas ({registro.length})</h3>
          <table className="w-full text-sm"><tbody>
            {registro.map(r => <tr key={r.sku} className="border-t border-slate-100"><td className="py-1 font-mono text-xs">{r.sku}</td><td className="font-mono text-xs">{r.codigo}</td><td className="text-xs">{r.nota}</td></tr>)}
          </tbody></table>
        </div>
      )}
    </div>
  );
}
