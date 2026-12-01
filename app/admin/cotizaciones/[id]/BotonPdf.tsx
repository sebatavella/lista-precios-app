'use client';
import { useState } from 'react';

export default function BotonPdf({ pedidoId }: { pedidoId: string }) {
  const [cargando, setCargando] = useState(false);

  async function abrir() {
    setCargando(true);
    // Se abre la pestaña antes de pedir el PDF para que el navegador no la bloquee
    const w = window.open('', '_blank');
    try {
      const res = await fetch(`/api/pedidos/${pedidoId}/pdf`);
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error ?? 'No se pudo generar el PDF');
      if (w) w.location.href = json.url; else window.location.href = json.url;
    } catch (e: any) {
      w?.close();
      alert(e.message);
    }
    setCargando(false);
  }

  return (
    <button onClick={abrir} disabled={cargando} className="btn-ghost border border-slate-300">
      {cargando ? 'Generando...' : '📄 Ver PDF'}
    </button>
  );
}
