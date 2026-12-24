'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import BejermanFicha from '@/app/components/BejermanFicha';
import FormGestion from '@/app/components/FormGestion';
import ListaAcciones from '@/app/components/ListaAcciones';
import { TIPOS_ACCION, CARGOS_CONTACTO, MOTIVOS_PERDIDA, fechaCorta, nombreTipo } from '@/lib/gestiones';
import { BadgeCategoria, ChipsSalud } from '@/app/components/Salud';

export const CLAVE_CUENTA_CARRITO = 'carteraCuentaId';

// Ficha de un cliente de la cartera: datos, Bejerman, seguimientos e historial de gestiones.
export default function FichaCuenta({ cuentaId, volver, linkDoc }: {
  cuentaId: string; volver: { href: string; texto: string }; linkDoc?: (doc: { id: string; tipo_documento: string }) => string | null;
}) {
  const router = useRouter();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [gestion, setGestion] = useState<string | null>(null);
  const [nuevaAcc, setNuevaAcc] = useState(false);
  const [acc, setAcc] = useState({ titulo: '', fecha_objetivo: '', prioridad: 'media', tipo: 'Seguimiento', detalle: '' });
  const [verCerradas, setVerCerradas] = useState(false);
  const [contacto, setContacto] = useState<any | null>(null);
  const [perdida, setPerdida] = useState<{ id: string; numero: number } | null>(null);
  const [motivo, setMotivo] = useState({ motivo: '', detalle: '' });

  async function guardarContacto(datos: any) {
    const r = await fetch(`/api/cartera/${cuentaId}/contactos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudo guardar el contacto: ' + (j.error ?? r.status)); return; }
    setContacto(null); cargar();
  }

  async function resultado(id: string, res: 'ganada' | 'perdida' | null, extra: any = {}) {
    const r = await fetch('/api/cotizaciones/resultado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, resultado: res, ...extra }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudo guardar: ' + (j.error ?? r.status)); return; }
    setPerdida(null); setMotivo({ motivo: '', detalle: '' }); cargar();
  }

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
        <div className="flex justify-between items-center">
          <h2 className="font-semibold">Contactos ({d.contactos.length})</h2>
          <button className="text-sm text-brand hover:underline" onClick={() => setContacto({ nombre: '', cargo: '', telefono: '', email: '', notas: '' })}>+ Agregar</button>
        </div>
        {d.contactos.length === 0 && !contacto && <p className="text-sm text-slate-500">Sin contactos cargados. Sumá al comprador, al de mantenimiento o ingeniería y al dueño.</p>}
        <div className="divide-y">
          {(d.contactos as any[]).map(ct => (
            <div key={ct.id} className="py-2 text-sm flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="font-medium">{ct.nombre}</span>
              {ct.cargo && <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100">{ct.cargo}</span>}
              {ct.telefono && <a className="text-brand" href={`tel:${String(ct.telefono).replace(/[^\d+]/g, '')}`}>{ct.telefono}</a>}
              {ct.email && <a className="text-brand" href={`mailto:${ct.email}`}>{ct.email}</a>}
              {ct.notas && <span className="text-xs text-slate-500">{ct.notas}</span>}
              <span className="ml-auto flex gap-2 text-xs">
                <button className="text-slate-500 hover:underline" onClick={() => setContacto(ct)}>Editar</button>
                <button className="text-red-600 hover:underline" onClick={() => confirm(`¿Quitar a ${ct.nombre}?`) && guardarContacto({ id: ct.id, activo: false })}>Quitar</button>
              </span>
            </div>
          ))}
        </div>
        {contacto && (
          <div className="border rounded p-3 space-y-2 bg-slate-50">
            <div className="grid grid-cols-2 gap-2">
              <input className="input" placeholder="Nombre" value={contacto.nombre ?? ''} onChange={e => setContacto({ ...contacto, nombre: e.target.value })} />
              <select className="input" value={contacto.cargo ?? ''} onChange={e => setContacto({ ...contacto, cargo: e.target.value })}>
                <option value="">Cargo / área</option>
                {CARGOS_CONTACTO.map(c => <option key={c}>{c}</option>)}
              </select>
              <input className="input" placeholder="Teléfono" value={contacto.telefono ?? ''} onChange={e => setContacto({ ...contacto, telefono: e.target.value })} />
              <input className="input" placeholder="Email" value={contacto.email ?? ''} onChange={e => setContacto({ ...contacto, email: e.target.value })} />
            </div>
            <input className="input" placeholder="Notas (horarios, cómo prefiere que lo contacten…)" value={contacto.notas ?? ''} onChange={e => setContacto({ ...contacto, notas: e.target.value })} />
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setContacto(null)}>Cancelar</button>
              <button className="btn-primary" disabled={!String(contacto.nombre ?? '').trim()} onClick={() => guardarContacto(contacto)}>Guardar</button>
            </div>
          </div>
        )}
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">Cotizaciones y pedidos de la lista ({d.documentos.length})</h2>
        {d.documentos.length === 0 && <p className="text-sm text-slate-500">Todavía no hay cotizaciones ni pedidos hechos desde la lista a este cliente.</p>}
        <div className="divide-y">
          {(d.documentos as any[]).map(doc => {
            const href = linkDoc?.(doc) ?? null;
            const esCot = doc.tipo_documento === 'cotizacion';
            return (
              <div key={doc.id} className="py-2 text-sm flex flex-wrap items-center gap-x-2 gap-y-1">
                {href ? <a className="font-medium text-brand hover:underline" href={href}>{esCot ? 'Cotización' : 'Pedido'} #{doc.numero}</a>
                      : <span className="font-medium">{esCot ? 'Cotización' : 'Pedido'} #{doc.numero}</span>}
                <span className="text-slate-500">{fechaCorta(String(doc.created_at).slice(0, 10))} · {Number(doc.total).toLocaleString('es-AR', { maximumFractionDigits: 0 })} {doc.moneda} · {doc.estado}</span>
                {doc.resultado === 'ganada' && <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-800">Ganada</span>}
                {doc.resultado === 'perdida' && <span className="text-xs px-1.5 py-0.5 rounded bg-red-100 text-red-800" title={doc.motivo_resultado ?? ''}>Perdida · {doc.motivo_resultado}</span>}
                {esCot && !doc.resultado && !['cumplido', 'confirmada'].includes(doc.estado) && (
                  <span className="ml-auto flex gap-1.5">
                    <button className="text-xs px-2 py-1 rounded border bg-green-50 text-green-800 border-green-200" onClick={() => resultado(doc.id, 'ganada')}>Ganada</button>
                    <button className="text-xs px-2 py-1 rounded border bg-red-50 text-red-800 border-red-200" onClick={() => setPerdida({ id: doc.id, numero: doc.numero })}>Perdida</button>
                  </span>
                )}
                {esCot && doc.resultado && !['cumplido', 'confirmada'].includes(doc.estado) && (
                  <button className="ml-auto text-xs text-slate-500 hover:underline" onClick={() => resultado(doc.id, null)}>Deshacer</button>
                )}
              </div>
            );
          })}
        </div>
        {perdida && (
          <div className="border rounded p-3 space-y-2 bg-red-50/50">
            <div className="text-sm font-medium">¿Por qué se perdió la cotización #{perdida.numero}?</div>
            <div className="flex flex-wrap gap-1.5">
              {MOTIVOS_PERDIDA.map(m => (
                <button key={m} type="button" onClick={() => setMotivo({ ...motivo, motivo: m })}
                  className={`px-2.5 py-1.5 rounded-full border text-xs ${motivo.motivo === m ? 'bg-brand text-white border-brand' : 'bg-white'}`}>{m}</button>
              ))}
            </div>
            <input className="input" placeholder="Detalle (opcional): a quién le compró, a qué precio…" value={motivo.detalle} onChange={e => setMotivo({ ...motivo, detalle: e.target.value })} />
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setPerdida(null)}>Cancelar</button>
              <button className="btn-primary" disabled={!motivo.motivo} onClick={() => resultado(perdida.id, 'perdida', motivo)}>Guardar</button>
            </div>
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
                {v.contacto && <span className="text-xs text-slate-600">con {v.contacto.nombre}{v.contacto.cargo ? ` (${v.contacto.cargo})` : ''}</span>}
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
