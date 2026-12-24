import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import Indicadores from '@/app/components/Indicadores';

export default async function IndicadoresPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/admin');
  const admin = createAdminClient();
  const [{ data: vs }, { data: cs }] = await Promise.all([
    admin.from('vendedores').select('id, nombre').is('distribuidor_id', null).order('nombre'),
    admin.from('cuentas').select('vendedor_id').not('vendedor_id', 'is', null),
  ]);
  const con = new Set((cs ?? []).map(c => c.vendedor_id));
  return <Indicadores vendedores={(vs ?? []).filter(v => con.has(v.id))} puedeEditarMetas />;
}
