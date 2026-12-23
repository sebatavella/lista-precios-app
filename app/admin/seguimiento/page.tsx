import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import SeguimientoEquipo from './seguimiento';

// Semana de cada viajante: ruta, clientes sin contactar y seguimientos pendientes.
export default async function SeguimientoPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/admin');
  const admin = createAdminClient();
  const { data: vendedores } = await admin.from('vendedores').select('id, nombre').is('distribuidor_id', null).eq('activo', true).order('nombre');
  return <SeguimientoEquipo vendedores={vendedores ?? []} />;
}
