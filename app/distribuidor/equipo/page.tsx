'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Vendedor = { id: string; nombre: string; email: string | null; telefono_whatsapp: string; activo: boolean };

export default function EquipoDistribuidor() {
  const supabase = createClient();
  const [vendedores, setVendedores] = useState<Vendedor[]>([]);
  const [form, setForm] = useState({ nombre: '', email: '', telefono_whatsapp: '' });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function cargar() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from('vendedores').select('*')
      .eq('distribuidor_id', user.id).order('nombre');
    setVendedores((data as Vendedor[]) ?? []);
  }
  useEffect(() => { cargar(); }, []);

  async function crear(e: React.FormEvent) {
    e.preventDefault(); setError(null); setOk(null);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const tel = form.telefono_whatsapp.replace(/\D/g, '');
    if (tel.length < 10) return setError('Ingresá el celular completo, con código de país (ej: 5493511234567).');
    const { error } = await supabase.from('vendedores').insert({
      nombre: form.nombre.trim(),
      email: form.email.trim() || null,
      telefono_whatsapp: tel,
      distribuidor_id: user.id,
    });
    if (error) return setError(error.message);
    setForm({ nombre: '', email: '', telefono_whatsapp: '' });
    setOk('Vendedor agregado.');
    await cargar();
  }

  async function toggleActivo(v: Vendedor) {
    await supabase.from('vendedores').update({ activo: !v.activo }).eq('id', v.id);
    await cargar();
  }

  async function borrar(v: Vendedor) {
    if (!confirm(`¿Borrar a ${v.nombre}?`)) return;
    setError(null);
    const { error } = await supabase.from('vendedores').delete().eq('id', v.id);
    if (error) setError('No se pudo borrar (puede tener clientes asignados). Desactivalo en su lugar.');
    await cargar();
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mi Equipo de Ventas</h1>
        <p className="text-sm text-slate-500">
          Cargá a tus vendedores. Cuando un cliente tuyo tiene un vendedor asignado, sus pedidos se envían por WhatsApp a su celular.
        </p>
      </div>

      <form onSubmit={crear} className="card grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="text-sm font-medium">Nombre</label>
          <input className="input" required value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} />
        </div>
        <div>
          <label className="text-sm font-medium">Email</label>
          <input className="input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="text-sm font-medium">Celular (WhatsApp)</label>
          <input className="input" required placeholder="5493511234567" value={form.telefono_whatsapp}
                 onChange={e => setForm({ ...form, telefono_whatsapp: e.target.value })} />
        </div>
        <button className="btn-primary">Agregar vendedor</button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {ok && <p className="text-sm text-green-700">{ok}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th className="py-2">Nombre</th><th>Email</th><th>Celular</th><th>Activo</th><th></th></tr>
          </thead>
          <tbody>
            {vendedores.map(v => (
              <tr key={v.id} className="border-t border-slate-100">
                <td className="py-2">{v.nombre}</td>
                <td>{v.email || '—'}</td>
                <td className="font-mono text-xs">{v.telefono_whatsapp}</td>
                <td>
                  <button onClick={() => toggleActivo(v)} className={v.activo ? 'text-green-600 underline' : 'text-red-500 underline'}>
                    {v.activo ? 'Sí' : 'No'}
                  </button>
                </td>
                <td className="text-right">
                  <button onClick={() => borrar(v)} className="text-xs text-red-600 underline">Borrar</button>
                </td>
              </tr>
            ))}
            {vendedores.length === 0 && (
              <tr><td colSpan={5} className="py-6 text-center text-slate-400">Todavía no cargaste vendedores.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
