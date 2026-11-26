'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Vendedor = { id: string; nombre: string; telefono_whatsapp: string; activo: boolean };

export default function VendedoresManager({ vendedoresIniciales }: { vendedoresIniciales: Vendedor[] }) {
  const supabase = createClient();
  const [vendedores, setVendedores] = useState(vendedoresIniciales);
  const [form, setForm] = useState({ nombre: '', telefono_whatsapp: '' });
  const [error, setError] = useState<string | null>(null);

  async function refrescar() {
    const { data } = await supabase.from('vendedores').select('*').order('nombre');
    setVendedores(data ?? []);
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const { error } = await supabase.from('vendedores').insert(form);
    if (error) return setError(error.message);
    setForm({ nombre: '', telefono_whatsapp: '' });
    await refrescar();
  }

  async function toggleActivo(v: Vendedor) {
    await supabase.from('vendedores').update({ activo: !v.activo }).eq('id', v.id);
    await refrescar();
  }

  async function borrar(id: string) {
    if (!confirm('¿Borrar vendedor?')) return;
    await supabase.from('vendedores').delete().eq('id', id);
    await refrescar();
  }

  return (
    <>
      <form onSubmit={crear} className="card grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <div>
          <label className="text-sm">Nombre</label>
          <input className="input" placeholder="Ej: Juan Pérez" value={form.nombre}
            onChange={e => setForm({ ...form, nombre: e.target.value })} required />
        </div>
        <div>
          <label className="text-sm">WhatsApp (con código de país)</label>
          <input className="input" placeholder="Ej: 5491123456789" value={form.telefono_whatsapp}
            onChange={e => setForm({ ...form, telefono_whatsapp: e.target.value })} required />
        </div>
        <button className="btn-primary">Agregar Vendedor</button>
      </form>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th>Nombre</th><th>WhatsApp</th><th>Activo</th><th></th></tr>
          </thead>
          <tbody>
            {vendedores.map(v => (
              <tr key={v.id} className="border-t border-slate-100">
                <td className="py-2 font-medium">{v.nombre}</td>
                <td className="font-mono text-xs">{v.telefono_whatsapp}</td>
                <td>
                  <input type="checkbox" checked={v.activo} onChange={() => toggleActivo(v)} />
                </td>
                <td className="text-right">
                  <button className="text-xs text-red-600 underline" onClick={() => borrar(v.id)}>borrar</button>
                </td>
              </tr>
            ))}
            {vendedores.length === 0 && (
              <tr><td colSpan={4} className="py-6 text-center text-slate-400">No hay vendedores cargados.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}