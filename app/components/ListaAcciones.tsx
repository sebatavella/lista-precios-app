'use client';
import Link from 'next/link';
import { fechaCorta } from '@/lib/gestiones';

const hoyLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });

// Seguimientos pendientes con cerrar, cancelar y reprogramar. Llama a onCambio después de cada cambio.
export default function ListaAcciones({ acciones, onCambio, linkFicha, mostrarCliente = true }: {
  acciones: any[]; onCambio: () => void; linkFicha?: (cuentaId: string) => string; mostrarCliente?: boolean;
}) {
  const hoy = hoyLocal();
  async function cambiar(id: string, cuerpo: Record<string, any>) {
    const r = await fetch('/api/acciones', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...cuerpo }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudo actualizar: ' + (j.error ?? r.status)); return; }
    onCambio();
  }
  function cerrar(a: any, estado: 'cerrada' | 'cancelada') {
    const nota = prompt(estado === 'cerrada' ? '¿Qué se hizo? (opcional)' : '¿Por qué se cancela? (opcional)');
    if (nota === null) return;
    cambiar(a.id, { estado, nota });
  }
  function reprogramar(a: any) {
    const f = prompt('Nueva fecha (AAAA-MM-DD)', a.fecha_objetivo ?? hoy);
    if (!f) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { alert('Fecha inválida: usá AAAA-MM-DD'); return; }
    cambiar(a.id, { fecha_objetivo: f });
  }
  if (acciones.length === 0) return <p className="text-sm text-slate-500">No hay seguimientos pendientes.</p>;
  return (
    <div className="divide-y">
      {acciones.map(a => {
        const vencida = a.fecha_objetivo && a.fecha_objetivo < hoy;
        const esHoy = a.fecha_objetivo === hoy;
        return (
          <div key={a.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs px-1.5 py-0.5 rounded ${vencida ? 'bg-red-100 text-red-800' : esHoy ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                  {a.fecha_objetivo ? (vencida ? `Vencida ${fechaCorta(a.fecha_objetivo)}` : esHoy ? 'Hoy' : fechaCorta(a.fecha_objetivo)) : 'Sin fecha'}
                </span>
                {a.prioridad === 'alta' && <span className="text-xs px-1.5 py-0.5 rounded bg-red-50 text-red-700">Alta</span>}
                <span className="font-medium text-sm">{a.titulo}</span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {mostrarCliente && a.cuenta_nombre && (linkFicha && a.cuenta_id
                  ? <Link className="text-brand hover:underline" href={linkFicha(a.cuenta_id)}>{a.cuenta_nombre}</Link>
                  : a.cuenta_nombre)}
                {mostrarCliente && a.cuenta_localidad ? ` · ${a.cuenta_localidad}` : ''}
                {a.tipo && a.tipo !== 'Seguimiento' ? ` · ${a.tipo}` : ''}
                {a.detalle ? ` · ${String(a.detalle).slice(0, 140)}` : ''}
              </div>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button className="text-xs px-2.5 py-1.5 rounded border bg-green-50 text-green-800 border-green-200" onClick={() => cerrar(a, 'cerrada')}>Hecho</button>
              <button className="text-xs px-2.5 py-1.5 rounded border" onClick={() => reprogramar(a)}>Reprogramar</button>
              <button className="text-xs px-2.5 py-1.5 rounded border text-slate-500" onClick={() => cerrar(a, 'cancelada')}>Cancelar</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
