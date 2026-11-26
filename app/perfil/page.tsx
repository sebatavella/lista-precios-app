'use client';
import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import BotonVolver from '../cliente/components/BotonVolver';

export default function MiPerfilPage() {
  const supabase = createClient();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState('');
  
  // Estados para cambio de contraseña
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // Mensajes de feedback
  const [errorDatos, setErrorDatos] = useState<string | null>(null);
  const [okDatos, setOkDatos] = useState<string | null>(null);
  const [errorPass, setErrorPass] = useState<string | null>(null);
  const [okPass, setOkPass] = useState<string | null>(null);

  useEffect(() => {
    const cargarPerfil = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }

      setEmail(user.email || '');

      const { data: profile } = await supabase
        .from('profiles')
        .select('nombre, rol')
        .eq('id', user.id)
        .single();

      if (profile) {
        setNombre(profile.nombre || '');
        setRol(profile.rol || '');
      }
      setLoading(false);
    };
    cargarPerfil();
  }, [supabase, router]);

  async function guardarDatos(e: React.FormEvent) {
    e.preventDefault();
    setErrorDatos(null); setOkDatos(null);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from('profiles')
      .update({ nombre })
      .eq('id', user.id);

    if (error) return setErrorDatos(error.message);
    setOkDatos('Datos actualizados correctamente.');
  }

  async function cambiarPassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorPass(null); setOkPass(null);

    if (nuevaPassword.length < 8) return setErrorPass('La contraseña debe tener al menos 8 caracteres.');
    if (nuevaPassword !== confirmPassword) return setErrorPass('Las contraseñas no coinciden.');

    const { error } = await supabase.auth.updateUser({ password: nuevaPassword });

    if (error) return setErrorPass(error.message);
    
    setOkPass('Contraseña actualizada correctamente.');
    setNuevaPassword('');
    setConfirmPassword('');
  }

  if (loading) return <div className="p-10 text-center">Cargando perfil...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <BotonVolver href="/" />

      <div>
        <h1 className="text-2xl font-semibold">Mi Perfil</h1>
        <p className="text-sm text-slate-500">Gestioná tus datos y contraseña.</p>
      </div>

      {/* Datos Personales */}
      <div className="card space-y-4">
        <h2 className="text-lg font-semibold border-b pb-2">Datos Personales</h2>
        
        <form onSubmit={guardarDatos} className="space-y-4">
          <div>
            <label className="text-sm font-medium">Email (no editable)</label>
            <input className="input bg-slate-100 cursor-not-allowed" type="email" value={email} disabled />
          </div>
          <div>
            <label className="text-sm font-medium">Nombre</label>
            <input className="input" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </div>
          <div>
            <label className="text-sm font-medium">Rol</label>
            <input className="input bg-slate-100 cursor-not-allowed capitalize" type="text" value={rol} disabled />
          </div>

          {errorDatos && <p className="text-sm text-red-600">{errorDatos}</p>}
          {okDatos && <p className="text-sm text-green-700">{okDatos}</p>}

          <button type="submit" className="btn-primary">Guardar Datos</button>
        </form>
      </div>

      {/* Cambio de Contraseña */}
      <div className="card space-y-4">
        <h2 className="text-lg font-semibold border-b pb-2">Cambiar Contraseña</h2>
        
        <form onSubmit={cambiarPassword} className="space-y-4">
          <div>
            <label className="text-sm font-medium">Nueva Contraseña</label>
            <input className="input" type="password" placeholder="Mínimo 8 caracteres" value={nuevaPassword} onChange={(e) => setNuevaPassword(e.target.value)} required />
          </div>
          <div>
            <label className="text-sm font-medium">Repetir Contraseña</label>
            <input className="input" type="password" placeholder="Repetir contraseña" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
          </div>

          {errorPass && <p className="text-sm text-red-600">{errorPass}</p>}
          {okPass && <p className="text-sm text-green-700">{okPass}</p>}

          <button type="submit" className="btn-primary bg-slate-800 hover:bg-slate-900">Cambiar Contraseña</button>
        </form>
      </div>
    </div>
  );
}