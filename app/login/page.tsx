'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Image from 'next/image';

type Modo = 'login' | 'registro';

function traducirError(msg: string) {
  if (msg.includes('Invalid login credentials')) return 'Email o contraseña incorrectos.';
  if (msg.includes('Email not confirmed')) return 'Todavía no confirmaste tu email. Revisá tu casilla.';
  if (msg.includes('Password should be at least')) return 'La contraseña debe tener al menos 8 caracteres.';
  if (msg.includes('rate limit')) return 'Demasiados intentos. Probá de nuevo en unos minutos.';
  return msg;
}

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [modo, setModo] = useState<Modo>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Si el link de confirmación del mail falló, el callback vuelve acá con ?error=confirmacion
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'confirmacion') {
      setError('No se pudo confirmar el email. Pedí un registro nuevo o ingresá si ya confirmaste.');
    }
  }, []);

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo);
    setError(null);
    setInfo(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null); setInfo(null);

    if (modo === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) { setError(traducirError(error.message)); setLoading(false); return; }
      router.push('/');
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: { nombre, empresa, telefono, registro_propio: true },
      },
    });
    if (error) { setError(traducirError(error.message)); setLoading(false); return; }

    // Sin confirmación de email activada: ya hay sesión, el middleware lo envía a /pendiente
    if (data.session) {
      router.push('/');
      router.refresh();
      return;
    }

    setInfo('Te enviamos un email para confirmar tu cuenta. Después de confirmarlo, revisaremos tu solicitud y te habilitaremos el acceso.');
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div className="w-full max-w-sm space-y-6">
        {/* LOGO */}
        <div className="flex justify-center">
          <Image
            src="/logo-hydrom.png"
            alt="Hydrom"
            width={200}
            height={80}
            className="object-contain"
            priority
          />
        </div>

        <form onSubmit={onSubmit} className="card space-y-4">
          <h1 className="text-xl font-semibold text-center">
            {modo === 'login' ? 'Iniciar sesión' : 'Solicitar acceso'}
          </h1>

          {modo === 'registro' && (
            <>
              <input className="input" type="text" placeholder="Nombre y apellido"
                     value={nombre} onChange={e => setNombre(e.target.value)} required />
              <input className="input" type="text" placeholder="Empresa"
                     value={empresa} onChange={e => setEmpresa(e.target.value)} required />
              <input className="input" type="tel" placeholder="Teléfono"
                     value={telefono} onChange={e => setTelefono(e.target.value)} required />
            </>
          )}

          <input className="input" type="email" placeholder="Email"
                 value={email} onChange={e => setEmail(e.target.value)} required />
          <input className="input" type="password" placeholder="Contraseña"
                 minLength={modo === 'registro' ? 8 : undefined}
                 value={password} onChange={e => setPassword(e.target.value)} required />

          {error && <p className="text-sm text-red-600">{error}</p>}
          {info && <p className="text-sm text-green-700">{info}</p>}

          <button className="btn-primary w-full" disabled={loading}>
            {modo === 'login'
              ? (loading ? 'Ingresando...' : 'Ingresar')
              : (loading ? 'Enviando...' : 'Solicitar acceso')}
          </button>

          {modo === 'login' && (
            <p className="text-center text-sm">
              <a href="/recuperar" className="text-blue-700 hover:underline">¿Olvidaste tu contraseña?</a>
            </p>
          )}

          <p className="text-center text-sm text-slate-500">
            {modo === 'login' ? (
              <>¿No tenés cuenta?{' '}
                <button type="button" className="text-blue-700 hover:underline"
                        onClick={() => cambiarModo('registro')}>Solicitá acceso</button></>
            ) : (
              <>¿Ya tenés cuenta?{' '}
                <button type="button" className="text-blue-700 hover:underline"
                        onClick={() => cambiarModo('login')}>Iniciá sesión</button></>
            )}
          </p>
        </form>

        <p className="text-center text-xs text-slate-400">
          Hydrom Oleodinámica S.R.L. · Sistema de Listas y Pedidos
        </p>
      </div>
    </div>
  );
}
