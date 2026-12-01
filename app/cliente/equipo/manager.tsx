'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function MiEquipoManager({ empleadosIniciales }: { empleadosIniciales: any[] }) {
  const router = useRouter();
  const [empleados, setEmpleados] = useState(empleadosIniciales);
  useEffect(() => setEmpleados(empleadosIniciales), [empleadosIniciales]);
  const [form, setForm] = useState({ email: '', nombre: '' });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function refrescar() {
    // La lista se vuelve a pedir al servidor (así no depende de permisos del navegador)
    router.refresh();
  }

  async function invitar(e: React.FormEvent) {
    e.preventDefault(); setError(null); setOk(null);
    const res = await fetch('/api/clientes/invitar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, rol: 'cliente', descuento_pct: 0 })
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error);

    if (json.mailEnviado) setOk(`Invitación enviada a ${form.email}`);
    else setOk(`No se pudo enviar el mail. Pasale este link a ${form.email}: ${json.linkAcceso ?? '(sin link)'}`);
    setForm({ email: '', nombre: '' });
    await refrescar();
  }

  async function cambiarActivo(id: string, activo: boolean) {
    if (!activo && !confirm('¿Dar de baja a este miembro del equipo? Ya no podrá acceder al sistema.')) return;
    setError(null);
    const res = await fetch('/api/mi-equipo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, activo })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setError(json.error ?? 'No se pudo actualizar');
    setEmpleados(prev => prev.map(e => e.id === id ? { ...e, activo } : e));
  }

  return (
    <>
      <form onSubmit={invitar} className="card grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <div>
          <label className="text-sm font-medium mb-1 block">Email</label>
          <input className="input" type="email" placeholder="Email del miembro" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
        </div>
        <div>
          <label className="text-sm font-medium mb-1 block">Nombre</label>
          <input className="input" placeholder="Nombre" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} required />
        </div>
        <button className="btn-primary">Invitar miembro del equipo</button>
      </form>

      {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
      {ok && <p className="text-green-700 text-sm mt-2">{ok}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="py-2">Email</th>
              <th>Nombre</th>
              <th>Activo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {empleados.map(e => (
              <tr key={e.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs">{e.email}</td>
                <td>{e.profiles?.nombre || '—'}</td>
                <td>
                  {e.activo 
                    ? <span className="text-green-600">Sí</span> 
                    : <span className="text-red-500">No</span>}
                </td>
                <td className="text-right">
                  <button onClick={() => cambiarActivo(e.id, !e.activo)} className="text-xs text-red-600 underline">
                    {e.activo ? 'Dar de baja' : 'Reactivar'}
                  </button>
                </td>
              </tr>
            ))}
            {empleados.length === 0 && (
              <tr><td colSpan={4} className="py-6 text-center text-slate-400">No hay miembros del equipo cargados.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}