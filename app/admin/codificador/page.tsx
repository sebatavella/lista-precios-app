import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esTecnico, puedeGestionarCodigos } from '@/lib/authz';
import { VCE40 } from '@/lib/codificador';
import CodificadorManager from './manager';
import CodificadorBombas from './bombas';

export const dynamic = 'force-dynamic';

export default async function CodificadorPage() {
  const actor = await getActor();
  if (!actor || !esTecnico(actor)) redirect('/');
  const admin = createAdminClient();

  const { data: regBombas } = await admin.from('codificador_skus').select('sku, codigo, nota').eq('familia', 'bombaG1A').order('sku');
  const [{ data: reg }, { data: prods }] = await Promise.all([
    admin.from('codificador_skus').select('sku, codigo, nota, created_at').like('sku', VCE40.prefijoSku + '.%').order('sku'),
    admin.from('productos').select('sku, nombre, codigo_configurador, activo').like('sku', VCE40.prefijoSku + '.%').order('sku'),
  ]);

  return (
    <div className="space-y-4 max-w-5xl">
      <h1 className="text-2xl font-semibold">Codificador</h1>
      <p className="text-sm text-slate-500">
        Arma el código del configurador y asigna el SKU (9 = válvula · 134 = VCE 40 armada · cuerpos ×10 · consecutivo).
        Hoy está la familia <b>VCE 40</b>; las demás se suman cuando se defina su designación.
      </p>
      <CodificadorManager registro={reg ?? []} productos={prods ?? []} esAdmin={puedeGestionarCodigos(actor)} />
      <CodificadorBombas registro={regBombas ?? []} />
    </div>
  );
}
