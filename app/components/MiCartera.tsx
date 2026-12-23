'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { pesos } from '@/app/components/BejermanFicha';
import { fechaCorta } from '@/lib/gestiones';

// Listado de la cartera del vendedor (o de todos, para el staff) con la última gestión y lo facturado.
export default function MiCartera({ linkFicha }: { linkFicha: (id: string) => string }) {
  const [cuentas, setCuentas] = useState<any[] | null>(null);
  const [busca, setBusca] = useState('');
  const [zona, setZona] = useState('');
  const [orden, setOrden] = useState<'nombre' | 'gestion' | 'facturado'>('nombre');

  useEffect(() => {
    fetch('/api/cartera').then(r => r.json()).then(j => setCuentas((j.cuentas ?? []).filter((c: any) => c.activo))).catch(() => setCuentas([]));
  }, []);

  const zonas = useMemo(() => Array.from(new Set((cuentas ?? []).map(c => c.zona).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es', { numeric: true })), [cuentas]);
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const l = (cuentas ?? []).filter(c => (!zona || c.zona === zona) &&
      (!q || [c.nombre, c.razon_social, c.localidad, c.codigo_bejerman].some(x => String(x ?? '').toLowerCase().includes(q))));
    if (orden === 'gestion') l.sort((a, b) => String(a.ultima_gestion ?? '').localeCompare(String(b.ultima_gestion ?? '')));
    if (orden === 'facturado') l.sort((a, b) => (b.bejerman?.neto_12m ?? 0) - (a.bejerman?.neto_12m ?? 0));
    return l;
  }, [cuentas, busca, zona, orden]);

  if (!cuentas) return <div className="card text-slate-500">Cargando cartera…</div>;
  return (
    <div className="space-y-3 max-w-4xl">
      <h1 className="text-xl font-semibold">Mi cartera ({cuentas.length})</h1>
      <div className="flex flex-wrap gap-2">
        <input className="input flex-1 min-w-[200px]" placeholder="Buscar cliente, localidad o código" value={busca} onChange={e => setBusca(e.target.value)} />
        <select className="input w-auto" value={zona} onChange={e => setZona(e.target.value)}>
          <option value="">Todas las zonas</option>
          {zonas.map(z => <option key={z}>{z}</option>)}
        </select>
        <select className="input w-auto" value={orden} onChange={e => setOrden(e.target.value as any)}>
          <option value="nombre">Por nombre</option>
          <option value="gestion">Menos gestionados primero</option>
          <option value="facturado">Más facturado primero</option>
        </select>
      </div>
      <div className="card p-0 divide-y">
        {lista.map(c => (
          <Link key={c.id} href={linkFicha(c.id)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50">
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm truncate">{c.nombre}</div>
              <div className="text-xs text-slate-500 truncate">{[c.localidad, c.zona].filter(Boolean).join(' · ') || '—'} · última gestión {c.ultima_gestion ? fechaCorta(c.ultima_gestion) : 'nunca'}</div>
            </div>
            <div className="text-right text-xs shrink-0">
              <div>{c.bejerman ? pesos(c.bejerman.neto_12m) : '—'}</div>
              {c.bejerman?.np_pendiente ? <div className="text-amber-700">NP {pesos(c.bejerman.np_pendiente)}</div> : null}
            </div>
          </Link>
        ))}
        {lista.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No hay clientes con ese filtro.</p>}
      </div>
    </div>
  );
}
