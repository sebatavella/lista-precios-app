'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { marcarCargado } from './actions';

export default function MarcarCargado({ pedidoId }: { pedidoId: string }) {
  const router = useRouter();
  const [numero, setNumero] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    setLoading(true); setError(null);
    try {
      await marcarCargado(pedidoId, numero);
      router.refresh();
    } catch (e: any) {
      setError(e.message ?? 'Error');
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1 items-center">
        <input className="input py-1 text-xs w-32" placeholder="N° en el sistema" value={numero} onChange={e => setNumero(e.target.value)} />
        <button type="button" onClick={guardar} disabled={loading || !numero.trim()} className="btn-primary py-1 px-2 text-xs">
          {loading ? '...' : 'Marcar cargado'}
        </button>
      </div>
      {error && <span className="text-[10px] text-red-600 max-w-[220px] text-right">{error}</span>}
    </div>
  );
}
