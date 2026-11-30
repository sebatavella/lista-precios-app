import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import MiEquipoManager from './manager';
import { redirect } from 'next/navigation';

export default async function MiEquipoPage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  // 1. Verificar que haya un usuario logueado
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // 2. Usar el cliente admin para leer el flag es_admin_cliente
  // (Evita problemas de RLS y de lectura de cookies en el servidor)
  const { data: cliente, error } = await admin
    .from('clientes')
    .select('empresa_id, es_admin_cliente')
    .eq('id', user.id)
    .single();

  // 3. Si no es admin, mostramos el cartel de acceso restringido
  if (error || !cliente?.es_admin_cliente) {
    return (
      <div className="p-10 text-center">
        <h2 className="text-xl font-semibold text-slate-700 mb-2">Acceso restringido</h2>
        <p className="text-slate-500 mb-4">No tenés permisos de administrador para ver esta sección.</p>
        <a href="/cliente/home" className="btn-primary">Volver al inicio</a>
      </div>
    );
  }

  // 4. Traer los empleados de la misma empresa
  const { data: empleados } = await admin
    .from('clientes')
    .select('*, profiles(nombre)')
    .eq('empresa_id', cliente.empresa_id)
    .neq('id', user.id);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Mi Equipo</h1>
        <p className="text-sm text-slate-500">Gestioná a los usuarios de tu empresa que pueden hacer pedidos.</p>
      </div>
      <MiEquipoManager empleadosIniciales={empleados ?? []} />
    </div>
  );
}