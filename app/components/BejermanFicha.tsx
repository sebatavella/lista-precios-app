'use client';
import { useEffect, useState } from 'react';

export const pesos = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n || 0);
const dia = (f: string | null) => f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '—';

// Datos de Bejerman de la ficha (Hydrom + Prueba): lo facturado, NP pendientes y últimos comprobantes
export default function BejermanFicha({ cuentaId }: { cuentaId: string }) {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [verTodasNp, setVerTodasNp] = useState(false);
  useEffect(() => {
    setD(null); setError('');
    fetch(`/api/cartera/${cuentaId}/bejerman`).then(async r => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setD(j); else setError(j.error ?? String(r.status));
    }).catch(() => setError('sin conexión'));
  }, [cuentaId]);
  if (error) return <p className="text-xs text-red-600">No se pudieron leer los datos de Bejerman: {error}</p>;
  if (!d) return <p className="text-xs text-slate-500">Cargando datos de Bejerman…</p>;
  if (d.clientes.length === 0) return (
    <p className="text-xs text-slate-500">Sin datos de Bejerman: la ficha no tiene código o ese cliente no compró en Hydrom ni en Prueba.</p>
  );
  const tot = (k: string) => d.clientes.reduce((a: number, c: any) => a + Number(c[k] ?? 0), 0);
  const nps = (d.np as any[]).filter(x => verTodasNp || Number(x.pendiente) > 0.0001);
  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-slate-50 rounded p-2"><div className="text-xs text-slate-500">Facturado últimos 12 meses</div><div className="font-semibold">{pesos(tot('neto_12m'))}</div></div>
        <div className="bg-slate-50 rounded p-2"><div className="text-xs text-slate-500">NP pendiente de entrega</div><div className="font-semibold">{pesos(tot('np_pendiente'))}</div></div>
        <div className="bg-slate-50 rounded p-2"><div className="text-xs text-slate-500">Facturado {new Date().getFullYear()}</div><div className="font-semibold">{pesos(tot('neto_anio'))}</div></div>
        <div className="bg-slate-50 rounded p-2"><div className="text-xs text-slate-500">Facturado {new Date().getFullYear() - 1}</div><div className="font-semibold">{pesos(tot('neto_anio_ant'))}</div></div>
      </div>
      <table className="w-full text-xs">
        <thead className="text-slate-500 text-left"><tr><th>Base</th><th>Código</th><th>Razón social</th><th className="text-right">12 meses</th><th className="text-right">Últ. factura</th></tr></thead>
        <tbody>{d.clientes.map((c: any) => (
          <tr key={c.base + c.cod} className="border-t"><td>{c.base}</td><td className="font-mono">{c.cod}</td><td>{c.razsoc}{!c.habilitado && <span className="text-amber-700"> (inhabilitado)</span>}</td>
            <td className="text-right">{pesos(Number(c.neto_12m))}</td><td className="text-right">{dia(c.ultima_fc)}</td></tr>
        ))}</tbody>
      </table>
      <div>
        <div className="flex justify-between items-center">
          <div className="font-medium">Notas de pedido {verTodasNp ? '(último año)' : 'pendientes'}</div>
          <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={verTodasNp} onChange={e => setVerTodasNp(e.target.checked)} /> Ver todas</label>
        </div>
        {nps.length === 0 ? <p className="text-xs text-slate-500">Ninguna.</p> : (
          <table className="w-full text-xs mt-1">
            <thead className="text-slate-500 text-left"><tr><th>NP</th><th>Fecha</th><th>Artículo</th><th className="text-right">Cant.</th><th className="text-right">Pend.</th><th className="text-right">Importe pend.</th></tr></thead>
            <tbody>{nps.map((x: any, i: number) => (
              <tr key={i} className="border-t align-top"><td className="whitespace-nowrap">{x.np}{x.base === 'Prueba' ? ' (P)' : ''}</td><td>{dia(x.femision)}</td>
                <td><span className="font-mono">{x.codigo}</span> {x.descr}{x.usd ? ' · USD' : ''}</td>
                <td className="text-right">{Number(x.cantidad)}</td><td className="text-right">{Number(x.pendiente)}</td><td className="text-right">{pesos(Number(x.importe_pend))}</td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <div>
        <div className="font-medium">Últimos comprobantes</div>
        <table className="w-full text-xs mt-1">
          <tbody>{(d.facturas as any[]).map((f, i) => (
            <tr key={i} className="border-t"><td>{dia(f.fecha)}</td><td>{f.tipo} {f.nro}{f.base === 'Prueba' ? ' (P)' : ''}</td><td className="text-right">{pesos(Number(f.neto))}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-400">Bejerman Hydrom y Prueba (P), importes netos sin IVA en pesos. Actualizado: {d.actualizado ? new Date(d.actualizado).toLocaleString('es-AR') : 'nunca'}.</p>
    </div>
  );
}

