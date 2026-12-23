'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import BejermanFicha from '@/app/components/BejermanFicha';
import FormGestion from '@/app/components/FormGestion';
import ListaAcciones from '@/app/components/ListaAcciones';
import { TIPOS_ACCION, fechaCorta, nombreTipo } from '@/lib/gestiones';
import { BadgeCategoria, ChipsSalud } from '@/app/components/Salud';

export const CLAVE_CUENTA_CARRITO = 'carteraCuentaId';

// Ficha de un cliente de la cartera: datos, Bejerman, seguimientos e historial de gestiones.
export default function FichaCuenta({ cuentaId, volver }: { cuentaId: string; volver: { href: string; texto: string } }) {
  const router = useRouter();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [gestion, setGestion] = useState<string | null>(null);
  const [nuevaAcc, setNuevaAcc] = useState(false);
  const [acc, setAcc] = useState({ titulo: '', fecha_objetivo: '', prioridad: 'media', tipo: 'Seguimiento', detalle: '' });
  const [verCerradas, setVerCerradas] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch(`/api/cartera/${cuentaId}/gestiones`);
    const j = await r.json().catch(() => ({}));
    if (r.ok) setD(j); else setError(j.error ?? String(r.status));
  }, [cuentaId]);
  useEffect(() => { cargar(); }, [cargar]);

  async function crearAccion() {
    const r = await fetch('/api/acciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...acc, cuenta_id: cuentaId }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudo crear: ' + (j.error ?? r.status)); return; }
    setNuevaAcc(false); setAcc({ titulo: '', fecha_objetivo: '', prioridad: 'media', tipo: 'Seguimiento', detalle: '' });
    cargar();
  }

  function cotizar() {
    try { localStorage.setItem(CLAVE_CUENTA_CARRITO, cuentaId); } catch {}
    router.push('/cliente/lista');
  }

  if (error) return <div className="card text-red-600">No se pudo abrir la ficha: {error}</div>;
  if (!d) return <div className="card text-slate-500">Cargando ficha…</div>;
  const c = d.cuenta;
  const pendientes = (d.acciones as any[]).filter(a => a.estado === 'pendiente')
    .sort((a, b) => String(a.fecha_objetivo ?? '9999').localeCompare(String(b.fecha_objetivo ?? '9999')));
  const cerradas = (d.acciones as any[]).filter(a => a.estado !== 'pendiente');
  const tel = String(c.telefono ?? '').replace(/[^\d+]/g, '');

  return (
    <div className="space-y-4 max-w-4xl">
      <Link href={volver.href} className="text-sm text-brand hover:underline">← {volver.texto}</Link>

      <div className="card space-y-3">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold flex items-center gap-2"><BadgeCategoria salud={c.salud} />{c.nombre}</h1>
            {c.razon_social && c.razon_social !== c.nombre && <div className="text-sm text-slate-500">{c.razon_social}</div>}
            <div className="text-sm text-slate-600 mt-1">
              {[c.localidad, c.provincia].filter(Boolean).join(', ')}{c.zona ? ` · Zona ${c.zona}` : ''}
              {c.codigo_bejerman ? ` · ${c.codigo_bejerman}` : ''}{c.vendedor_nombre ? ` · ${c.vendedor_nombre}` : ''}
            </div>
            <div className="text-sm mt-1 flex flex-wrap gap-x-3">
              {tel && <a className="text-brand" href={`tel:${tel}`}>{c.telefono}</a>}
              {c.email && <a className="text-brand" href={`mailto:${c.email}`}>{c.email}</a>}
              {c.contacto && <span className="text-slate-600">Contacto: {c.contacto}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-start">
            <button className="btn-primary" onClick={() => setGestion('visita')}>Registrar gestión</button>
            <button className="btn-ghost border" onClick={() => setNuevaAcc(true)}>Nuevo seguimiento</button>
            <button className="btn-ghost border" onClick={cotizar}>Cotizar / pedido</button>
          </div>
        </div>
        {c.salud && (
          <div className="text-sm text-slate-600 flex flex-wrap items-center gap-2">
            <span>Categoría {c.salud.categoria}{c.salud.manual ? ' (fijada a mano)' : ''} · contacto cada {c.salud.frecuencia} días · último contacto {c.salud.ultimo_contacto ? fechaCorta(c.salud.ultimo_contacto) : 'nunca'}</span>
            <ChipsSalud salud={c.salud} />
          </div>
        )}
        {c.observaciones && <p className="text-sm text-slate-600 whitespace-pre-line">{c.observaciones}</p>}
      </div>

      {nuevaAcc && (
        <div className="card space-y-2">
          <div className="font-medium">Nuevo seguimiento</div>
          <input className="input" placeholder="Qué hay que hacer" value={acc.titulo} onChange={e => setAcc({ ...acc, titulo: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <input type="date" className="input" value={acc.fecha_objetivo} onChange={e => setAcc({ ...acc, fecha_objetivo: e.target.value })} />
            <select className="input" value={acc.tipo} onChange={e => setAcc({ ...acc, tipo: e.target.value })}>
              {TIPOS_ACCION.map(t => <option key={t}>{t}</option>)}
            </select>
            <select className="input" value={acc.prioridad} onChange={e => setAcc({ ...acc, prioridad: e.target.value })}>
              <option value="alta">Prioridad alta</option><option value="media">Prioridad media</option><option value="baja">Prioridad baja</option>
            </select>
          </div>
          <textarea className="input" rows={2} placeholder="Detalle (opcional)" value={acc.detalle} onChange={e => setAcc({ ...acc, detalle: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setNuevaAcc(false)}>Cancelar</button>
            <button className="btn-primary" disabled={!acc.titulo.trim()} onClick={crearAccion}>Crear</button>
          </div>
        </div>
      )}

      <div className="card space-y-2">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold">Seguimientos pendientes ({pendientes.length})</h2>
          {cerradas.length > 0 && <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={verCerradas} onChange={e => setVerCerradas(e.target.checked)} /> Ver cerrados ({cerradas.length})</label>}
        </div>
        <ListaAcciones acciones={pendientes} onCambio={cargar} mostrarCliente={false} />
        {verCerradas && (
          <div className="border-t pt-2 space-y-1">
            {cerradas.map(a => (
              <div key={a.id} className="text-xs text-slate-500">
                {a.estado === 'cerrada' ? '✓' : '✕'} {a.titulo}{a.cerrada_at ? ` · ${fechaCorta(String(a.cerrada_at).slice(0, 10))}` : ''}{a.nota_cierre ? ` · ${a.nota_cierre}` : ''}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">Bejerman</h2>
        <BejermanFicha cuentaId={cuentaId} />
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">Gestiones ({d.visitas.length})</h2>
        {d.visitas.length === 0 && <p className="text-sm text-slate-500">Todavía no hay gestiones registradas.</p>}
        <div className="divide-y">
          {(d.visitas as any[]).map(v => (
            <div key={v.id} className="py-2 text-sm">
              <div className="flex flex-wrap gap-x-2 items-center">
                <span className="font-medium">{fechaCorta(v.fecha)}{v.hora ? ` ${String(v.hora).slice(0, 5)}` : ''}</span>
                <span className="text-slate-600">{nombreTipo(v.tipo)}{v.tipo === 'visita' && !v.visito ? ' (no lo encontró)' : ''}</span>
                {v.resultado && <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100">{v.resultado}</span>}
                {v.contacto_efectivo && <span className="text-xs text-green-700">contacto efectivo</span>}
                {v.pidio_cotizacion && <span className="text-xs text-blue-700">pidió cotización</span>}
                {v.pedido_directo && <span className="text-xs text-blue-700">pedido</span>}
                <span className="text-xs text-slate-400">{v.vendedor_nombre ?? ''}{v.origen === 'sgc' ? ' · SGC 360' : ''}</span>
              </div>
              {v.observaciones && <div className="text-slate-600 whitespace-pre-line mt-0.5">{v.observaciones}</div>}
            </div>
          ))}
        </div>
      </div>

      {gestion && <FormGestion cuentaId={cuentaId} cuentaNombre={c.nombre} tipoInicial={gestion}
        onClose={() => setGestion(null)} onSaved={() => { setGestion(null); cargar(); }} />}
    </div>
  );
}
