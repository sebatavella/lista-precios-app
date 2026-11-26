'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Image from 'next/image';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setError(error.message); setLoading(false); return; }
    router.push('/');
    router.refresh();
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
          <h1 className="text-xl font-semibold text-center">Iniciar sesión</h1>
          <input className="input" type="email" placeholder="Email"
                 value={email} onChange={e => setEmail(e.target.value)} required />
          <input className="input" type="password" placeholder="Contraseña"
                 value={password} onChange={e => setPassword(e.target.value)} required />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-primary w-full" disabled={loading}>
            {loading ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Hydrom Oleodinámica S.R.L. · Sistema de Listas y Pedidos
        </p>
      </div>
    </div>
  );
}