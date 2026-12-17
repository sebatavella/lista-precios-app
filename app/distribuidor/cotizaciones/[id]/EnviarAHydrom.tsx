'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { marcarEnviadoAHydrom } from '../actions';

// El distribuidor le pide a Hydrom la mercadería de un pedido de su cliente,
// con los precios y descuentos de su propia lista (como si lo hiciera desde su carrito).
export default function EnviarAHydrom({ pedidoId, numero, clienteNombre, items, aNombreDistribuidor }: {
  pedidoId: string; numero: number; clienteNombre: string; items: { producto_id: string; cantidad: number }[]; aNombreDistribuidor?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar() {
    if (!confirm(`Se va a enviar a Hydrom un pedido con los ${items.length} ítem(s) del pedido #${numero}, a tus precios de distribuidor. ¿Continuar?`)) return;
    setLoading(true); setError(null);
    // La pestaña de WhatsApp se abre ya, en el clic, para que el navegador no la bloquee
    const w = window.open('', '_blank');
    try {
      const res = await fetch('/api/pedidos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad })),
          tipo_documento: 'pedido',
          ...(aNombreDistribuidor ? { a_nombre_distribuidor: true } : {}),
          notas: `Pedido #${numero} de ${clienteNombre}`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'No se pudo enviar el pedido');
      const creados: { numero: number; link: string }[] = json.pedidos ?? [];
      if (creados.length === 0) throw new Error('No se pudo enviar el pedido');
      await marcarEnviadoAHydrom(pedidoId, creados[0].numero);
      if (creados[0].link) { if (w) w.location.href = creados[0].link; else window.location.href = creados[0].link; }
      else w?.close();
      router.refresh();
    } catch (e: any) {
      w?.close();
      setError(e.message ?? 'Error');
    }
    setLoading(false);
  }

  return (
    <div className="card space-y-2">
      <p className="text-sm text-slate-600">¿Necesitás esta mercadería? Enviá el pedido a Hydrom con tus precios de distribuidor.</p>
      <button type="button" onClick={enviar} disabled={loading} className="btn-primary">
        {loading ? 'Enviando...' : 'Enviar a Hydrom'}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
