'use client';
import { useState } from 'react';

export default function SelectorVendedor({
  clienteId, vendedorId, vendedores,
}: { clienteId: string; vendedorId: string | null; vendedores: { id: string; nombre: string }[] }) {
  const [valor, setValor] = useState(vendedorId ?? '');
  const [estado, setEstado] = useState<'' | 'guardando' | 'ok' | 'error'>('');

  async function cambiar(nuevo: string) {
    setValor(nuevo); setEstado('guardando');
    const res = await fetch('/api/clientes/vendedor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cliente_id: clienteId, vendedor_id: nuevo || null }),
    });
    setEstado(res.ok ? 'ok' : 'error');
    if (res.ok) setTimeout(() => setEstado(''), 1500);
  }

  return (
    <div className="flex items-center gap-2">
      <select className="input py-1 text-xs" value={valor} onChange={e => cambiar(e.target.value)}>
        <option value="">Sin asignar</option>
        {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
      </select>
      {estado === 'guardando' && <span className="text-xs text-slate-400">...</span>}
      {estado === 'ok' && <span className="text-xs text-green-600">✓</span>}
      {estado === 'error' && <span className="text-xs text-red-600">Error</span>}
    </div>
  );
}
