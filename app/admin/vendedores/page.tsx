import { createClient } from '@/lib/supabase/server';
import VendedoresManager from './manager';
import { getActor, esAdmin, esStaff } from '@/lib/authz';

export default async function VendedoresPage() {
  const supabase = await createClient();
  const actor = await getActor();
  const { data: vendedores } = await supabase
    .from('vendedores')
    .select('*')
    .is('distribuidor_id', null)
    .order('nombre');

  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">Vendedores</h1>
      <VendedoresManager vendedoresIniciales={vendedores ?? []} soloLectura={!actor || !esAdmin(actor)} puedeSuplencia={!!actor && esStaff(actor)} />
    </div>
  );
}