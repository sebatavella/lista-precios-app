'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { configuradorPorKey } from '@/lib/configuradores';

export type Grupo = { configurador: string; codigo: string; primera: string; clientes: string[] };
export type CatOpt = { id: string; nombre: string };

function Tarjeta({ g, categorias }: { g: Grupo; categorias: CatOpt[] }) {
  const router = useRouter();
  const cfg = configuradorPorKey(g.configurador);
  const [sku, setSku] = useState('');
  const [nombre, setNombre] = useState(`${cfg?.titulo ?? g.configurador} ${g.codigo}`);
  const [moneda, setMoneda] = useState('ARS');
  const [precio, setPrecio] = useState('');
  const [iva, setIva] = useState('21');
  const [cat, setCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(accion: 'crear' | 'rechazar') {
    setError(null);
    let motivo = '';
    if (accion === 'rechazar') {
      const m = prompt('Motivo del rechazo (opcional, se le envía al cliente):');
      if (m === null) return;
      motivo = m;
    }
    setBusy(true);
    const res = await fetch('/api/solicitudes-configurador/resolver', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accion, configurador: g.configurador, codigo: g.codigo, motivo,
        sku, nombre, moneda, precio_neto: precio.replace(',', '.'), iva_pct: iva.replace(',', '.'), categoria_id: cat || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? 'Error');
    router.refresh();
  }

  return (
    <div className="card space-y-3">
      <div className="flex justify-between items-start gap-3 flex-wrap">
        <div>
          <div className="text-xs text-slate-500">{cfg?.icon} {cfg?.titulo ?? g.configurador}</div>
          <div className="font-mono font-bold text-brand break-all">{g.codigo}</div>
        </div>
        <div className="text-xs text-slate-500 text-right">
          {g.clientes.length} {g.clientes.length === 1 ? 'pedido' : 'pedidos'} · desde {new Date(g.primera).toLocaleDateString('es-AR')}
          <div className="max-w-xs truncate" title={g.clientes.join(', ')}>{g.clientes.join(', ')}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
        <div className="md:col-span-2"><label className="text-xs">SKU</label>
          <input className="input" value={sku} onChange={e => setSku(e.target.value)} placeholder="7.101.010.022" /></div>
        <div className="md:col-span-4"><label className="text-xs">Nombre</label>
          <input className="input" value={nombre} onChange={e => setNombre(e.target.value)} /></div>
        <div><label className="text-xs">Moneda</label>
          <select className="input" value={moneda} onChange={e => setMoneda(e.target.value)}><option>ARS</option><option>USD</option></select></div>
        <div><label className="text-xs">Precio neto</label>
          <input className="input" inputMode="decimal" value={precio} onChange={e => setPrecio(e.target.value)} /></div>
        <div><label className="text-xs">IVA %</label>
          <select className="input" value={iva} onChange={e => setIva(e.target.value)}><option>21</option><option>10.5</option></select></div>
        <div className="md:col-span-3"><label className="text-xs">Categoría (solo si es SKU nuevo)</label>
          <select className="input" value={cat} onChange={e => setCat(e.target.value)}>
            <option value="">— Sin categoría —</option>
            {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select></div>
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy || !sku || !precio} onClick={() => enviar('crear')}>
          {busy ? 'Guardando...' : 'Crear producto y avisar'}
        </button>
        <button className="btn-ghost text-red-600" disabled={busy} onClick={() => enviar('rechazar')}>Rechazar</button>
      </div>
    </div>
  );
}

export default function SolicitudesManager({ grupos, categorias, historial }: { grupos: Grupo[]; categorias: CatOpt[]; historial: any[] }) {
  return (
    <div className="space-y-4">
      {grupos.length === 0 && <div className="card text-sm text-slate-500">No hay solicitudes pendientes.</div>}
      {grupos.map(g => <Tarjeta key={`${g.configurador}|${g.codigo}`} g={g} categorias={categorias} />)}

      {historial.length > 0 && (
        <div className="card overflow-x-auto">
          <h2 className="font-semibold mb-2">Últimas resueltas</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-1">Código</th><th>Estado</th><th>SKU</th><th className="text-right">Precio</th><th>Fecha</th></tr></thead>
            <tbody>
              {historial.map((h, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="py-1 font-mono text-xs">{h.codigo}</td>
                  <td>{h.estado === 'resuelta' ? '✅ Resuelta' : '⛔ Rechazada'}</td>
                  <td className="font-mono text-xs">{h.productos?.sku ?? '—'}</td>
                  <td className="text-right">{h.productos ? `${h.productos.moneda} ${h.productos.precio_neto}` : '—'}</td>
                  <td className="text-xs text-slate-500">{h.resuelta_at ? new Date(h.resuelta_at).toLocaleDateString('es-AR') : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
