import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Image from 'next/image';

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    redirect('/login');
  }
  
  const { data: profile } = await supabase
    .from('profiles').select('rol').eq('id', user.id).single();
    
  if (profile?.rol === 'cliente') {
    redirect('/cliente/home'); // <-- Cambiamos la redirección
  } else if (profile?.rol === 'distribuidor' || profile?.rol === 'vendedor') {
    redirect('/distribuidor');
  } else if (profile?.rol === 'admin' || profile?.rol === 'supervisor') {
    redirect('/admin/pedidos');
  } else if (profile?.rol === 'ingenieria') {
    redirect('/admin/codificador');
  } else {
    redirect('/login');
  }

  // (Este código nunca se ejecuta porque siempre redirige, 
  // pero lo dejamos por si acaso)
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-4">
      <Image src="/logo-hydrom.png" alt="Hydrom" width={200} height={80} className="object-contain animate-pulse" />
      <p className="text-slate-500">Cargando sistema...</p>
    </div>
  );
}