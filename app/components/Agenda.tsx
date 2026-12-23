'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import FormGestion from '@/app/components/FormGestion';
import ListaAcciones from '@/app/components/ListaAcciones';
import { fechaCorta, sumarDias } from '@/lib/gestiones';
import { BadgeCategoria, ChipsSalud } from '@/app/components/Salud';

const ESTADOS: Record<string, [string, string]> = {
  visitado: ['Visitado', 'bg-green-100 text-green-800'],
  contactado: ['Contactado', 'bg-blue-100 text-blue-800'],
  intentado: ['Sin contacto', 'bg-amber-100 text-amber-800'],
  pendiente: ['Pendiente', 'bg-slate-100 text-slate-600'],
};

// Semana de un vendedor: su ruta con el estado de cada cliente, los de la ruta anterior sin contactar y sus seguimientos.
export default function Agenda({ vendedorId, linkFicha }: { vendedorId?: string; linkFicha: (id: string) => string }) {
  const [semana, setSemana] = useState<string>('');
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [gestion, setGestion] = useState<{ id: string; nombre: string; tipo: string } | null>(null);

  const cargar = useCallback(async () => {
    const q = new URLSearchParams();
    if (vendedorId) q.set('vendedor_id', vendedorId);
    if (semana) q.set('semana', semana);
    const r = await fetch('/api/agenda?' + q.toString());
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setD(j); setError(''); } else setError(j.error ?? String(r.status));
  }, [vendedorId, semana]);
  useEffect(() => { cargar(); }, [cargar]);

  if (error) return <div className="card text-red-600">{error}</div>;
  if (!d) return <div className="card text-slate-500">Cargando…</div>;
  const esEstaSemana = d.hoy >= d.semana.desde && d.hoy <= d.semana.hasta;
  const cuenta = (e: string) => d.clientes.filter((c: any) => c.estado === e).length;

  const filaCliente = (c: any, tipoSugerido: string) => (
    <div key={c.id} className="py-2.5 flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <BadgeCategoria salud={c.salud} />
          <Link href={linkFicha(c.id)} className="font-medium text-sm text-brand hover:underline">{c.nombre}</Link>
          <ChipsSalud salud={c.salud} />
        </div>
        <div className="text-xs text-slate-500">
          {c.localidad || '—'} · última gestión {c.ultima_gestion ? fechaCorta(c.ultima_gestion) : 'nunca'}
          {c.telefono ? <> · <a className="text-brand" href={`tel:${String(c.telefono).replace(/[^\d+]/g, '')}`}>{c.telefono}</a></> : ''}
        </div>
      </div>
      {c.estado && <span className={`text-xs px-2 py-0.5 rounded shrink-0 ${ESTADOS[c.estado][1]}`}>{ESTADOS[c.estado][0]}</span>}
      <button className="text-xs px-2.5 py-1.5 rounded border shrink-0" onClick={() => setGestion({ id: c.id, nombre: c.nombre, tipo: tipoSugerido })}>Registrar</button>
    </div>
  );

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div>
          <h1 className="text-xl font-semibold">{d.vendedor?.nombre ?? 'Mi semana'}</h1>
          <div className="text-sm text-slate-500">Semana del {fechaCorta(d.semana.desde)} al {fechaCorta(d.semana.hasta)} · {d.gestionesSemana} gestiones registradas</div>
        </div>
        <div className="flex gap-1">
          <button className="btn-ghost border text-sm" onClick={() => setSemana(sumarDias(d.semana.desde, -7))}>← Anterior</button>
          {!esEstaSemana && <button className="btn-ghost border text-sm" onClick={() => setSemana('')}>Esta semana</button>}
          <button className="btn-ghost border text-sm" onClick={() => setSemana(sumarDias(d.semana.desde, 7))}>Siguiente →</button>
        </div>
      </div>

      <div className="card space-y-2">
        <div className="flex flex-wrap justify-between gap-2 items-baseline">
          <h2 className="font-semibold">Ruta: {d.ruta ? d.ruta.zonas.join(' + ') : 'sin ruta definida'}</h2>
          {d.clientes.length > 0 && <div className="text-xs text-slate-500">
            {d.clientes.length} clientes · {cuenta('visitado')} visitados · {cuenta('contactado')} contactados · {cuenta('pendiente') + cuenta('intentado')} pendientes
          </div>}
        </div>
        {d.ruta?.observaciones && <p className="text-sm text-slate-600">{d.ruta.observaciones}</p>}
        {!d.ruta && <p className="text-sm text-slate-500">El coordinador todavía no definió la ruta de esta semana.</p>}
        {d.ruta && d.clientes.length === 0 && <p className="text-sm text-slate-500">No hay clientes activos en esa zona.</p>}
        <div className="divide-y">{d.clientes.map((c: any) => filaCliente(c, 'visita'))}</div>
      </div>

      {d.sinContacto.length > 0 && (
        <div className="card space-y-2 border-amber-200">
          <h2 className="font-semibold">Para contactar por teléfono o mail ({d.sinContacto.length})</h2>
          <p className="text-xs text-slate-500">Clientes de la ruta anterior ({d.rutaAnterior?.zonas.join(' + ')}) que no se visitaron ni se contactaron.</p>
          <div className="divide-y">{d.sinContacto.map((c: any) => filaCliente(c, 'llamada'))}</div>
        </div>
      )}

      {d.atrasados?.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Clientes A y B atrasados fuera de la ruta ({d.atrasados.length})</h2>
          <p className="text-xs text-slate-500">Pasaron más días que su frecuencia de contacto (A cada 15 días, B cada 30). Un llamado, WhatsApp o mail con contacto efectivo los pone al día.</p>
          <div className="divide-y">{d.atrasados.map((c: any) => filaCliente(c, 'llamada'))}</div>
        </div>
      )}

      {d.enfriando?.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Clientes que se están enfriando ({d.enfriando.length})</h2>
          <p className="text-xs text-slate-500">Llevan más del doble de su ritmo habitual sin comprar, según Bejerman.</p>
          <div className="divide-y">{d.enfriando.map((c: any) => filaCliente(c, 'llamada'))}</div>
        </div>
      )}

      <div className="card space-y-2">
        <h2 className="font-semibold">Seguimientos pendientes ({d.acciones.length})</h2>
        <ListaAcciones acciones={d.acciones} onCambio={cargar} linkFicha={linkFicha} />
      </div>

      {gestion && <FormGestion cuentaId={gestion.id} cuentaNombre={gestion.nombre} tipoInicial={gestion.tipo}
        onClose={() => setGestion(null)} onSaved={() => { setGestion(null); cargar(); }} />}
    </div>
  );
}
