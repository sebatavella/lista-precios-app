'use client';
import { useEffect, useState } from 'react';

export default function AdminTomasPage() {
  const [mostrar, setMostrar] = useState<boolean | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => { fetch('/api/tomas-config').then(r => r.json()).then(j => { setMostrar(j.mostrar_nir); setTotal(j.total); }); }, []);
  async function cambiar(v: boolean) {
    setMsg('');
    const res = await fetch('/api/tomas-config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mostrar_nir: v }) });
    if (res.ok) setMostrar(v); else setMsg('No se pudo guardar.');
  }
  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Tomas de fuerza</h1>
        <p className="text-sm text-slate-500">Selector por marca y modelo de camión y de caja ({total ?? '…'} registros cargados).</p>
      </div>
      <div className="card flex items-center justify-between gap-4">
        <div>
          <div className="font-medium">Mostrar códigos NIR a los clientes</div>
          <div className="text-xs text-slate-500">Si lo desactivás, el selector muestra solo los códigos Hydrom, la alternativa y el código M.</div>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={mostrar ?? true} disabled={mostrar === null} onChange={e => cambiar(e.target.checked)} />
          {mostrar === false ? 'Ocultos' : 'Visibles'}
        </label>
      </div>
      {msg && <div className="text-sm text-red-600">{msg}</div>}
      <p className="text-xs text-slate-400">Para corregir o agregar registros por ahora se carga una nueva versión de los datos (pasame el CSV exportado del programa).</p>
    </div>
  );
}
