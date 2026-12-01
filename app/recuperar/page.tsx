'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export default function RecuperarPage() {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch('/api/recuperar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email })
    }).catch(() => {});
    setLoading(false);
    setEnviado(true);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Image src="/logo-hydrom.png" alt="Hydrom" width={200} height={80} className="object-contain" priority />
        </div>
        <div className="card space-y-4">
          <h1 className="text-xl font-semibold text-center">Recuperar contraseña</h1>
          {enviado ? (
            <p className="text-sm text-green-700">
              Si el email corresponde a una cuenta activa, te enviamos un link para elegir una contraseña nueva.
              Revisá también la carpeta de spam.
            </p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <p className="text-sm text-slate-500">Ingresá tu email y te mandamos un link para elegir una contraseña nueva.</p>
              <input className="input" type="email" placeholder="Email" value={email}
                     onChange={e => setEmail(e.target.value)} required />
              <button className="btn-primary w-full" disabled={loading}>{loading ? 'Enviando...' : 'Enviar link'}</button>
            </form>
          )}
          <p className="text-center text-sm">
            <Link href="/login" className="text-blue-700 hover:underline">Volver a iniciar sesión</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
