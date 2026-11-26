'use client';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';

export default function ActivarPage() {
  const router = useRouter();
  const supabase = createClient();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
      else setError('Link inválido o expirado. Por favor, solicitá una nueva invitación.');
    });
  }, [supabase]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');
    if (!aceptaTerminos) return setError('Debés aceptar los términos y condiciones para continuar.');

    setLoading(true);

    // 1. Actualizar contraseña
    const { data: { user }, error: errPass } = await supabase.auth.updateUser({ password });
    
    if (errPass) {
      setError(errPass.message);
      setLoading(false);
      return;
    }

    // 2. Registrar aceptación de términos
    if (user) {
      await supabase.from('profiles').update({ 
        terminos_aceptados_at: new Date().toISOString() 
      }).eq('id', user.id);
    }

    router.push('/cliente/home');
  }

  if (!ready) return <div className="min-h-screen flex items-center justify-center p-4 text-center text-slate-500">{error ?? 'Verificando invitación...'}</div>;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <form onSubmit={onSubmit} className="card w-full max-w-md space-y-4">
        <div className="text-center mb-4">
          <h1 className="text-xl font-semibold text-brand">Activá tu cuenta</h1>
          <p className="text-sm text-slate-500 mt-1">Creá tu contraseña para ingresar al sistema.</p>
        </div>

        <div>
          <label className="text-sm font-medium">Contraseña</label>
          <input className="input mt-1" type="password" placeholder="Mínimo 8 caracteres"
                 value={password} onChange={e => setPassword(e.target.value)} required />
        </div>

        <div>
          <label className="text-sm font-medium">Repetir contraseña</label>
          <input className="input mt-1" type="password" placeholder="Repetir contraseña"
                 value={confirm} onChange={e => setConfirm(e.target.value)} required />
        </div>

        <div className="flex items-start gap-2 pt-2">
          <input 
            type="checkbox" 
            id="terminos" 
            checked={aceptaTerminos} 
            onChange={e => setAceptaTerminos(e.target.checked)}
            className="mt-1"
          />
          <label htmlFor="terminos" className="text-xs text-slate-600 leading-tight cursor-pointer">
            Acepto los <Link href="/terminos" target="_blank" className="text-brand underline font-medium">Términos y Condiciones</Link> de uso de la plataforma de Hydrom Oleodinámica S.R.L.
          </label>
        </div>

        {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}

        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? 'Guardando...' : 'Guardar y entrar'}
        </button>
      </form>
    </div>
  );
}