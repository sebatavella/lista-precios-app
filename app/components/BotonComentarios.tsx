'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';

// Botón flotante para que cualquier usuario deje un comentario: error, mejora u otro.
export default function BotonComentarios() {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<'bug' | 'mejora' | 'otro'>('mejora');
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  function cerrar() { setAbierto(false); setError(null); setEnviado(false); }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const res = await fetch('/api/comentarios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, mensaje, pagina: pathname, navegador: navigator.userAgent }),
    });
    const json = await res.json().catch(() => ({}));
    setEnviando(false);
    if (!res.ok) return setError(json.error ?? 'No se pudo enviar. Probá de nuevo.');
    setEnviado(true);
    setMensaje('');
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="fixed bottom-4 right-4 z-40 rounded-full bg-brand text-white shadow-lg px-4 py-2 text-sm font-medium hover:opacity-90 print:hidden"
        aria-label="Dejar un comentario"
      >
        💬 Comentarios
      </button>

      {abierto && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={cerrar}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
            {enviado ? (
              <div className="text-center space-y-3">
                <p className="text-lg font-semibold">¡Gracias!</p>
                <p className="text-sm text-slate-600">Recibimos tu comentario y lo vamos a revisar.</p>
                <button type="button" className="btn-primary" onClick={cerrar}>Cerrar</button>
              </div>
            ) : (
              <form onSubmit={enviar} className="space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h2 className="font-semibold">Dejanos tu comentario</h2>
                    <p className="text-xs text-slate-500">Nos ayuda a mejorar la lista. Contanos qué pasó o qué te gustaría.</p>
                  </div>
                  <button type="button" onClick={cerrar} className="text-slate-400 hover:text-slate-600 text-xl leading-none" aria-label="Cerrar">×</button>
                </div>

                <div className="flex gap-2 text-sm">
                  {([['bug', '🐞 Error'], ['mejora', '💡 Mejora'], ['otro', '💬 Otro']] as const).map(([v, label]) => (
                    <button key={v} type="button" onClick={() => setTipo(v)}
                      className={`px-3 py-1.5 rounded-md border ${tipo === v ? 'bg-brand text-white border-brand' : 'bg-white border-slate-200 hover:bg-slate-50'}`}>
                      {label}
                    </button>
                  ))}
                </div>

                <textarea
                  className="input w-full min-h-[120px]"
                  placeholder={tipo === 'bug' ? 'Qué estabas haciendo y qué pasó (si podés, qué esperabas que pasara)…' : 'Escribí tu comentario…'}
                  value={mensaje}
                  onChange={e => setMensaje(e.target.value)}
                  maxLength={4000}
                  required
                />
                <p className="text-[11px] text-slate-400">Se envía junto con la pantalla en la que estás ({pathname}) y tu usuario.</p>

                {error && <p className="text-red-600 text-sm">{error}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn-ghost" onClick={cerrar}>Cancelar</button>
                  <button type="submit" className="btn-primary" disabled={enviando || mensaje.trim().length < 3}>
                    {enviando ? 'Enviando…' : 'Enviar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
