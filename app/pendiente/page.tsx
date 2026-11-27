'use client';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Image from 'next/image';

export default function PendientePage() {
  const router = useRouter();
  const supabase = createClient();

  async function salir() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Image src="/logo-hydrom.png" alt="Hydrom" width={200} height={80}
                 className="object-contain" priority />
        </div>

        <div className="card space-y-4 text-center">
          <h1 className="text-xl font-semibold">Cuenta pendiente de aprobación</h1>
          <p className="text-sm text-slate-600">
            Recibimos tu solicitud. Cuando la revisemos, vas a poder ingresar al sistema con tu email y contraseña.
          </p>
          <button className="btn-primary w-full" onClick={() => { router.push('/'); router.refresh(); }}>
            Revisar de nuevo
          </button>
          <button className="text-sm text-slate-500 hover:underline" onClick={salir}>
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
