'use client';
import { useEffect, useState } from 'react';
import { TIPOS_GESTION, RESULTADOS } from '@/lib/gestiones';

const hoyLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const horaLocal = () => new Date().toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false });

// Registrar una gestión (visita, llamada, WhatsApp, mail) con un cliente de la cartera. Pensado para el celular.
export default function FormGestion({ cuentaId, cuentaNombre, tipoInicial = 'visita', onClose, onSaved }: {
  cuentaId: string; cuentaNombre: string; tipoInicial?: string; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState({
    tipo: tipoInicial, fecha: hoyLocal(), hora: horaLocal(), visito: true, contacto_efectivo: true,
    resultado: '', pidio_cotizacion: false, pedido_directo: false, observaciones: '',
    proxima_accion: '', proxima_titulo: '', contacto_id: '',
  });
  const [contactos, setContactos] = useState<any[]>([]);
  useEffect(() => {
    fetch(`/api/cartera/${cuentaId}/contactos`).then(r => r.ok ? r.json() : null).then(j => setContactos(j?.contactos ?? [])).catch(() => {});
  }, [cuentaId]);
  const [guardando, setGuardando] = useState(false);
  const set = (k: string, v: any) => setF(x => ({ ...x, [k]: v }));

  function elegirResultado(r: string) {
    setF(x => ({
      ...x, resultado: r,
      pidio_cotizacion: r === 'Pidió cotización' ? true : x.pidio_cotizacion,
      pedido_directo: r === 'Pedido directo' ? true : x.pedido_directo,
      contacto_efectivo: r === 'No se logró contacto' ? false : x.contacto_efectivo,
    }));
  }

  async function guardar() {
    setGuardando(true);
    const r = await fetch('/api/gestiones', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, cuenta_id: cuentaId, visito: f.tipo === 'visita' ? f.visito : false }),
    });
    const j = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) { alert('No se pudo guardar: ' + (j.error ?? r.status)); return; }
    onSaved();
  }

  const si = (k: 'visito' | 'contacto_efectivo' | 'pidio_cotizacion' | 'pedido_directo', label: string) => (
    <label className="flex items-center gap-2 text-sm py-1">
      <input type="checkbox" className="w-5 h-5" checked={f[k]} onChange={e => set(k, e.target.checked)} /> {label}
    </label>
  );

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-lg max-h-[95vh] overflow-y-auto rounded-t-xl sm:rounded-lg p-5 space-y-4 shadow-xl">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h2 className="text-lg font-semibold">Registrar gestión</h2>
            <p className="text-sm text-slate-500">{cuentaNombre}</p>
          </div>
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {TIPOS_GESTION.filter(t => t.id !== 'otro').map(t => (
            <button key={t.id} type="button" onClick={() => set('tipo', t.id)}
              className={`py-2 rounded border text-sm ${f.tipo === t.id ? 'bg-brand text-white border-brand' : 'bg-white'}`}>{t.nombre.replace(' presencial', '')}</button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-xs text-slate-500">Fecha</label><input type="date" className="input" value={f.fecha} max={hoyLocal()} onChange={e => set('fecha', e.target.value)} /></div>
          <div><label className="text-xs text-slate-500">Hora</label><input type="time" className="input" value={f.hora} onChange={e => set('hora', e.target.value)} /></div>
        </div>

        {contactos.length > 0 && (
          <div>
            <label className="text-xs text-slate-500">Con quién hablaste</label>
            <select className="input" value={f.contacto_id} onChange={e => set('contacto_id', e.target.value)}>
              <option value="">—</option>
              {contactos.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.cargo ? ` (${c.cargo})` : ''}</option>)}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-x-2">
          {f.tipo === 'visita' && si('visito', 'Lo visité')}
          {si('contacto_efectivo', 'Hubo contacto efectivo')}
          {si('pidio_cotizacion', 'Pidió cotización')}
          {si('pedido_directo', 'Hizo un pedido')}
        </div>

        <div>
          <label className="text-xs text-slate-500">Resultado</label>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {RESULTADOS.map(r => (
              <button key={r} type="button" onClick={() => elegirResultado(f.resultado === r ? '' : r)}
                className={`px-2.5 py-1.5 rounded-full border text-xs ${f.resultado === r ? 'bg-brand text-white border-brand' : 'bg-white'}`}>{r}</button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-500">Observaciones</label>
          <textarea className="input" rows={3} value={f.observaciones} onChange={e => set('observaciones', e.target.value)}
                    placeholder="Qué se habló, qué necesita, a quién ver la próxima vez" />
        </div>

        <div className="border rounded p-3 space-y-2 bg-slate-50">
          <div className="text-sm font-medium">Próxima acción (opcional)</div>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" className="input" value={f.proxima_accion} min={f.fecha} onChange={e => set('proxima_accion', e.target.value)} />
            <input className="input" placeholder="Qué hacer" value={f.proxima_titulo} onChange={e => set('proxima_titulo', e.target.value)} />
          </div>
          <p className="text-xs text-slate-500">Queda como seguimiento pendiente para esa fecha.</p>
        </div>

        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar gestión'}</button>
        </div>
      </div>
    </div>
  );
}
