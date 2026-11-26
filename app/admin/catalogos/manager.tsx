'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Camisa = { id: number; diametro_pulgadas: number; activo: boolean };
type Vastago = { id: number; diametro_mm: number; activo: boolean };
type Motor = { id: number; grupo: string; caudal_lmin: number; desplazamiento_cm3rev: number; activo: boolean };

export default function CatalogosManager({ 
  camisasIniciales, 
  vastagosIniciales,
  motoresIniciales
}: { 
  camisasIniciales: Camisa[]; 
  vastagosIniciales: Vastago[];
  motoresIniciales: Motor[];
}) {
  const supabase = createClient();
  
  const [camisas, setCamisas] = useState(camisasIniciales);
  const [vastagos, setVastagos] = useState(vastagosIniciales);
  const [motores, setMotores] = useState(motoresIniciales);
  
  // Estados para nuevos items
  const [nuevaCamisa, setNuevaCamisa] = useState('');
  const [nuevoVastago, setNuevoVastago] = useState('');
  const [nuevoMotor, setNuevoMotor] = useState({ grupo: '', caudal: '', desplazamiento: '' });
  const [error, setError] = useState<string | null>(null);

  async function refrescar() {
    const [{ data: c }, { data: v }, { data: m }] = await Promise.all([
      supabase.from('camisas').select('*').order('diametro_pulgadas'),
      supabase.from('vastagos').select('*').order('diametro_mm'),
      supabase.from('motores').select('*').order('grupo')
    ]);
    setCamisas(c ?? []);
    setVastagos(v ?? []);
    setMotores(m ?? []);
  }

  // --- Camisas ---
  async function agregarCamisa(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!nuevaCamisa) return;
    const { error } = await supabase.from('camisas').insert({ diametro_pulgadas: Number(nuevaCamisa), activo: true });
    if (error) return setError(error.message);
    setNuevaCamisa('');
    await refrescar();
  }

  async function toggleCamisa(id: number, activo: boolean) {
    await supabase.from('camisas').update({ activo: !activo }).eq('id', id);
    await refrescar();
  }

  // --- Vástagos ---
  async function agregarVastago(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!nuevoVastago) return;
    const { error } = await supabase.from('vastagos').insert({ diametro_mm: Number(nuevoVastago), activo: true });
    if (error) return setError(error.message);
    setNuevoVastago('');
    await refrescar();
  }

  async function toggleVastago(id: number, activo: boolean) {
    await supabase.from('vastagos').update({ activo: !activo }).eq('id', id);
    await refrescar();
  }

  // --- Motores ---
  async function agregarMotor(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!nuevoMotor.grupo) return;
    const { error } = await supabase.from('motores').insert({
      grupo: nuevoMotor.grupo,
      caudal_lmin: Number(nuevoMotor.caudal),
      desplazamiento_cm3rev: Number(nuevoMotor.desplazamiento),
      activo: true
    });
    if (error) return setError(error.message);
    setNuevoMotor({ grupo: '', caudal: '', desplazamiento: '' });
    await refrescar();
  }

  async function toggleMotor(id: number, activo: boolean) {
    await supabase.from('motores').update({ activo: !activo }).eq('id', id);
    await refrescar();
  }

  async function borrarMotor(id: number) {
    if (!confirm('¿Borrar motor?')) return;
    await supabase.from('motores').delete().eq('id', id);
    await refrescar();
  }

  return (
    <div className="space-y-6">
      {error && <div className="text-red-600 text-sm bg-red-50 p-2 rounded">{error}</div>}
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* CAMISAS */}
        <div className="card">
          <h2 className="font-semibold text-lg mb-4">Camisas (Pulgadas)</h2>
          <form onSubmit={agregarCamisa} className="flex gap-2 mb-4">
            <input type="number" step="0.25" min="0.5" placeholder="Ej: 5" value={nuevaCamisa} onChange={e => setNuevaCamisa(e.target.value)} className="input" required />
            <button className="btn-primary">Agregar</button>
          </form>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th>Diámetro</th><th>mm</th><th>Activo</th></tr></thead>
            <tbody>
              {camisas.map(c => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="py-2 font-medium">{c.diametro_pulgadas}"</td>
                  <td className="text-slate-500">{(c.diametro_pulgadas * 25.4).toFixed(1)} mm</td>
                  <td><input type="checkbox" checked={c.activo} onChange={() => toggleCamisa(c.id, c.activo)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* VASTAGOS */}
        <div className="card">
          <h2 className="font-semibold text-lg mb-4">Vástagos (mm)</h2>
          <form onSubmit={agregarVastago} className="flex gap-2 mb-4">
            <input type="number" step="0.01" min="1" placeholder="Ej: 38.1" value={nuevoVastago} onChange={e => setNuevoVastago(e.target.value)} className="input" required />
            <button className="btn-primary">Agregar</button>
          </form>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th>Diámetro (mm)</th><th>Activo</th></tr></thead>
            <tbody>
              {vastagos.map(v => (
                <tr key={v.id} className="border-t border-slate-100">
                  <td className="py-2 font-medium">{v.diametro_mm} mm</td>
                  <td><input type="checkbox" checked={v.activo} onChange={() => toggleVastago(v.id, v.activo)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MOTORES */}
      <div className="card">
        <h2 className="font-semibold text-lg mb-4">Motores a Engranaje</h2>
        <form onSubmit={agregarMotor} className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-4">
          <input type="text" placeholder="Grupo (ej: M1A 11)" value={nuevoMotor.grupo} onChange={e => setNuevoMotor({ ...nuevoMotor, grupo: e.target.value })} className="input" required />
          <input type="number" step="0.01" placeholder="Caudal (L/min)" value={nuevoMotor.caudal} onChange={e => setNuevoMotor({ ...nuevoMotor, caudal: e.target.value })} className="input" required />
          <input type="number" step="0.01" placeholder="Desplaz. (cm³/rev)" value={nuevoMotor.desplazamiento} onChange={e => setNuevoMotor({ ...nuevoMotor, desplazamiento: e.target.value })} className="input" required />
          <button className="btn-primary">Agregar Motor</button>
        </form>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th>Grupo</th><th>Caudal (L/min)</th><th>Desplaz. (cm³/rev)</th><th>Activo</th><th></th></tr>
          </thead>
          <tbody>
            {motores.map(m => (
              <tr key={m.id} className="border-t border-slate-100">
                <td className="py-2 font-medium">{m.grupo}</td>
                <td>{m.caudal_lmin}</td>
                <td>{m.desplazamiento_cm3rev}</td>
                <td><input type="checkbox" checked={m.activo} onChange={() => toggleMotor(m.id, m.activo)} /></td>
                <td className="text-right"><button onClick={() => borrarMotor(m.id)} className="text-xs text-red-600 underline">borrar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}