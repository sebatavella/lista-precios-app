'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

// Descuento de un cliente, editable por el distribuidor (hasta su propio descuento)
export default function DescuentoEditable({ clienteId, descuento }: { clienteId: string; descuento: number }) {
  const router = useRouter();
  const [valor, setValor] = useState(String(descuento));
  const [estado, setEstado] = useState<'' | 'guardando' | 'ok' | 'error'>('');
  const [msg, setMsg] = useState('');
  const cambiado = Number(valor) !== descuento;

  async function guardar() {
    setEstado('guardando'); setMsg('');
    const res = await fetch('/api/clientes/descuento', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: clienteId, descuento_pct: Number(valor) }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setEstado('error'); setMsg(j.error || 'No se pudo guardar'); return; }
    setEstado('ok'); router.refresh();
    setTimeout(() => setEstado(''), 1500);
  }

  return (
    <div className="flex items-center gap-1">
      <input type="number" min={0} max={100} step="0.01" value={valor} onChange={e => { setValor(e.target.value); setEstado(''); }}
        className="w-16 h-8 rounded border border-slate-300 px-1 text-center text-xs" />
      <span className="text-xs text-slate-500">%</span>
      {cambiado && <button onClick={guardar} disabled={estado === 'guardando'} className="text-xs text-brand underline ml-1">{estado === 'guardando' ? '...' : 'Guardar'}</button>}
      {estado === 'ok' && <span className="text-xs text-green-600">✓</span>}
      {estado === 'error' && <span className="text-xs text-red-600 max-w-[160px]">{msg}</span>}
    </div>
  );
}
