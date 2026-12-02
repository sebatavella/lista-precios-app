'use client';
import { useState } from 'react';

export default function SolicitarCodigo({ configurador, codigo }: { configurador: string; codigo: string }) {
  const [estado, setEstado] = useState<'idle' | 'enviando' | 'ok' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  async function enviar() {
    setEstado('enviando');
    try {
      const res = await fetch('/api/solicitudes-configurador', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ configurador, codigo }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(json.error ?? 'No pudimos enviar la solicitud.'); setEstado('error'); return; }
      setMsg(json.yaSolicitada ? 'Ya habías solicitado esta combinación. Te avisamos apenas esté lista.' : 'Solicitud enviada. Te avisamos por mail apenas tengamos el código y el precio.');
      setEstado('ok');
    } catch {
      setMsg('No pudimos enviar la solicitud.'); setEstado('error');
    }
  }

  if (estado === 'ok') return <div className="text-green-700 bg-green-50 p-3 rounded text-sm">{msg}</div>;

  return (
    <div className="space-y-2">
      <div className="text-amber-800 bg-amber-50 p-3 rounded text-sm">
        Esa combinación todavía no está en nuestra lista. Podés pedirnos el código y el precio.
      </div>
      <button onClick={enviar} disabled={estado === 'enviando'} className="btn-primary w-full py-3">
        {estado === 'enviando' ? 'Enviando...' : 'Solicitar código y precio'}
      </button>
      {estado === 'error' && <div className="text-red-600 bg-red-50 p-3 rounded text-sm">{msg}</div>}
    </div>
  );
}
