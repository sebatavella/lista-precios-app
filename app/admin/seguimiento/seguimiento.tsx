'use client';
import { useState } from 'react';
import Agenda from '@/app/components/Agenda';

export default function SeguimientoEquipo({ vendedores }: { vendedores: { id: string; nombre: string }[] }) {
  const [vend, setVend] = useState(vendedores[0]?.id ?? '');
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold">Seguimiento de vendedores</h1>
        <select className="input w-auto ml-auto" value={vend} onChange={e => setVend(e.target.value)}>
          {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
        </select>
      </div>
      {vend ? <Agenda key={vend} vendedorId={vend} linkFicha={id => `/admin/cartera/${id}`} /> : <p className="text-slate-500">No hay vendedores de Hydrom activos.</p>}
    </div>
  );
}
