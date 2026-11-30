'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';

export default function NuevoClienteDistribuidor() {
  const router = useRouter();
  const supabase = createClient();
  const [vendedores, setVendedores] = useState<{ id: string; nombre: string }[]>([]);
  const [form, setForm] = useState({ email: '', nombre: '', descuento_pct: 0, vendedor_id: '' });

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('vendedores').select('id, nombre')
        .eq('distribuidor_id', user.id).eq('activo', true).order('nombre');
      setVendedores(data ?? []);
    })();
  }, []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);

    const res = await fetch('/api/clientes/invitar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, vendedor_id: form.vendedor_id || null, rol: 'cliente' })
    });

    const json = await res.json();
    setLoading(false);
    
    if (!res.ok) return setError(json.error);
    
    // La persona elige su contraseña con el link que le llega por mail
    if (json.mailEnviado) {
      alert('¡Cliente creado! Le enviamos un mail para que elija su contraseña.');
    } else {
      alert(`Cliente creado, pero no se pudo enviar el mail. Pasale este link para que elija su contraseña:\n\n${json.linkAcceso ?? ''}`);
    }
    router.push('/distribuidor');
  }

  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-2xl font-semibold mb-4">Invitar a un Nuevo Cliente</h1>
      <form onSubmit={handleSubmit} className="card space-y-4">
        <div>
          <label className="text-sm font-medium">Email</label>
          <input type="email" required className="input" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="text-sm font-medium">Nombre</label>
          <input type="text" required className="input" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} />
        </div>
        <div>
          <label className="text-sm font-medium">Descuento (%)</label>
          <input type="number" required min="0" max="100" className="input" value={form.descuento_pct} onChange={e => setForm({ ...form, descuento_pct: Number(e.target.value) })} />
        </div>
        <div>
          <label className="text-sm font-medium">Vendedor asignado</label>
          <select className="input" value={form.vendedor_id} onChange={e => setForm({ ...form, vendedor_id: e.target.value })}>
            <option value="">Sin asignar</option>
            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
          {vendedores.length === 0 && <p className="text-xs text-slate-400 mt-1">Todavía no cargaste vendedores. Podés hacerlo en "Mi Equipo".</p>}
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}
        
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => router.push('/distribuidor')} className="btn-ghost">Cancelar</button>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Invitando...' : 'Crear Cliente'}
          </button>
        </div>
      </form>
    </div>
  );
}