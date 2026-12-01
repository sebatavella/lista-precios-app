import { createAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import ClientesManager from './manager';
import { getActor, esAdmin, esStaff } from '@/lib/authz';

export default async function ClientesPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/');
  // Lectura con la clave de servicio (ya verificamos que es admin/supervisor), así la lista
  // no depende de las políticas de lectura de cada tabla y siempre trae nombres y roles.
  const supabase = createAdminClient();
  const soyAdmin = !!actor && esAdmin(actor);
  
  // 1. Traemos los clientes
  const { data: clientes } = await supabase
    .from('clientes')
    .select('*, profiles(nombre, rol), vendedores!vendedor_id(nombre), distribuidor:distribuidor_id(profiles(nombre))')
    .order('created_at', { ascending: false });

  // 2. Traemos los vendedores
  const { data: vendedores } = await supabase
    .from('vendedores')
    .select('*')
    .eq('activo', true)
    .is('distribuidor_id', null)
    .order('nombre');

  // 3. Traemos los distribuidores (usuarios con rol distribuidor)
  const { data: distProfiles } = await supabase
    .from('profiles')
    .select('id, nombre')
    .eq('rol', 'distribuidor');

  const distribuidores = distProfiles?.map(p => ({ id: p.id, nombre: p.nombre })) || [];

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <h1 className="text-2xl font-semibold">Clientes</h1>
      <ClientesManager 
        clientesIniciales={clientes ?? []} 
        vendedores={vendedores ?? []} 
        distribuidores={distribuidores}
        esAdmin={soyAdmin}
      />
    </div>
  );
}