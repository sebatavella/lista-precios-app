import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { nirVisible } from '@/lib/tomasConfig';
import { registrarBusqueda } from '@/lib/busquedaLog';
import BotonVolver from '../components/BotonVolver';
import BuscadorTomas from './BuscadorTomas';

export const dynamic = 'force-dynamic';

export default async function TomasDeFuerzaPage() {
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: regs, error }, { data: cfg }] = await Promise.all([
    admin.from('tomas_fuerza')
      .select('id, veh_marca, veh_modelo, caja_marca, caja_modelo, toma_linea, toma_aplic, cod_nir, cod_alternativa, sku, cod_m, observaciones')
      .order('orden').limit(5000),
    admin.from('config').select('value').eq('key', 'tomas_mostrar_nir').maybeSingle(),
  ]);

  // Productos Hydrom a los que apuntan los registros (precio y botón de compra, con la sesión del usuario)
  const skus = Array.from(new Set((regs ?? []).map(r => r.sku).filter(Boolean))) as string[];
  const { data: prods } = skus.length
    ? await supabase.from('productos').select('*').eq('activo', true).in('sku', skus)
    : { data: [] as any[] };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <BotonVolver href="/cliente/home" />
      <div>
        <h1 className="text-2xl font-semibold">Selector de Toma de Fuerza</h1>
        <p className="text-sm text-slate-500">Buscá por vehículo, por caja, o por texto libre.</p>
      </div>
      {error
        ? <div className="card text-sm text-amber-700">El selector todavía no está disponible (falta cargar los datos).</div>
        : <BuscadorTomas registros={regs ?? []} productos={prods ?? []} mostrarNir={nirVisible(cfg?.value)} />}
    </div>
  );
}
