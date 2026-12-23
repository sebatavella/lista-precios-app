import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import CronogramaRutas from './cronograma';

// Cronograma de rutas: qué zona recorre cada viajante cada semana. Lo define el coordinador (admin o supervisor).
export default async function RutasPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/admin');
  const admin = createAdminClient();
  // Solo los vendedores de Hydrom con clientes en la cartera
  const [{ data: vendedores }, { data: cs }] = await Promise.all([
    admin.from('vendedores').select('id, nombre').is('distribuidor_id', null).eq('activo', true).order('nombre'),
    admin.from('cuentas').select('vendedor_id').eq('activo', true).not('vendedor_id', 'is', null),
  ]);
  const conCartera = new Set((cs ?? []).map(c => c.vendedor_id));
  return <CronogramaRutas vendedores={(vendedores ?? []).filter(v => conCartera.has(v.id))} />;
}
