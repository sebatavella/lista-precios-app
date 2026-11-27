'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Image from 'next/image';

function traducirError(msg: string) {
  if (msg.includes('Password should be at least')) return 'La contraseña debe tener al menos 8 caracteres.';
  if (msg.includes('same as the old')) return 'La nueva contraseña tiene que ser distinta a la anterior.';
  if (msg.includes('session missing') || msg.includes('Auth session')) {
    return 'El enlace venció o ya fue usado. Pedí que te lo reenvíen.';
  }
  return msg;
}

export default function EstablecerPasswordPage() {
  const router = useRouter();
  const supabase = createClient();
  const [password, setPassword] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verificado, setVerificado] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    if (password !== repetir) { setError('Las contraseñas no coinciden.'); return; }
    setLoading(true);

    // El token se canjea acá (al enviar el formulario) y no al abrir el link
    const tokenHash = new URLSearchParams(window.location.search).get('token_hash');
    if (tokenHash && !verificado) {
      const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
      if (error) {
        setError('El enlace venció o ya fue usado. Pedí que te lo reenvíen.');
        setLoading(false);
        return;
      }
      setVerificado(true);
    }

    const { error: errPass } = await supabase.auth.updateUser({ password });
    if (errPass) { setError(traducirError(errPass.message)); setLoading(false); return; }

    router.push('/');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Image src="/logo-hydrom.png" alt="Hydrom" width={200} height={80}
                 className="object-contain" priority />
        </div>

        <form onSubmit={onSubmit} className="card space-y-4">
          <h1 className="text-xl font-semibold text-center">Elegí tu contraseña</h1>
          <input className="input" type="password" placeholder="Contraseña nueva (mín. 8 caracteres)"
                 minLength={8} value={password} onChange={e => setPassword(e.target.value)} required />
          <input className="input" type="password" placeholder="Repetí la contraseña"
                 minLength={8} value={repetir} onChange={e => setRepetir(e.target.value)} required />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-primary w-full" disabled={loading}>
            {loading ? 'Guardando...' : 'Guardar y entrar'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Hydrom Oleodinámica S.R.L. · Sistema de Listas y Pedidos
        </p>
      </div>
    </div>
  );
}
