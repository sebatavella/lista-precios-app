import { createAdminClient } from '@/lib/supabase/admin';
import { paginaSoloAdmin } from '@/lib/authz';
import { traerTodos } from '@/lib/precios';
import { CADENA_DEFAULT } from '@/lib/precios';
import PreciosManager from './manager';
import CostosPanel from './costos';

export const dynamic = 'force-dynamic';

export default async function PreciosPage() {
  await paginaSoloAdmin();
  const admin = createAdminClient();

  const [categorias, aumentos] = await Promise.all([
    traerTodos(admin, 'categorias', 'id, nombre, parent_id, margen', 'nombre'),
    admin.from('aumentos')
      .select('id, fecha, factor, nota, alcance_texto, productos_afectados, revertido_at, created_at')
      .order('created_at', { ascending: false }).limit(60).then(r => r.data ?? []),
  ]);

  const { data: cad } = await admin.from('config').select('value').eq('key', 'precios_cadena').maybeSingle();
  const cadena: number[] = Array.isArray(cad?.value) && cad!.value.length ? cad!.value.map(Number) : CADENA_DEFAULT;

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-baseline gap-4">
        <h1 className="text-2xl font-semibold">Precios: aumentos</h1>
        <a href="/admin/precios/historial" className="text-sm text-brand-600 hover:underline">Ver historial de un producto →</a>
      </div>
      <p className="text-sm text-slate-500">
        Un aumento multiplica el precio actual por un factor (1,06 = +6%) en las categorías que elijas (con todas sus subcategorías)
        o en una lista de códigos. Antes de aplicarlo ves la vista previa; queda registrado, sube la versión de la lista y se puede revertir.
      </p>
      <div className="card space-y-2">
        <h2 className="font-semibold">Archivos para Bejerman</h2>
        <p className="text-sm text-slate-500">Precios actuales de los productos activos con precio, en el formato de las hojas &ldquo;Para base datos&rdquo;. Los códigos con letras no se incluyen.</p>
        <div className="flex gap-2">
          <a className="btn-primary" href="/api/precios/exportar-bejerman?moneda=ARS">Descargar pesos</a>
          <a className="btn-primary" href="/api/precios/exportar-bejerman?moneda=USD">Descargar dólares</a>
          <a className="btn-ghost" href="/api/precios/exportar-bejerman?moneda=ARS&formato=csv">Pesos (CSV)</a>
          <a className="btn-ghost" href="/api/precios/exportar-bejerman?moneda=USD&formato=csv">Dólares (CSV)</a>
        </div>
      </div>
      <PreciosManager categorias={categorias} aumentos={aumentos as any} />
      <CostosPanel categorias={categorias} cadena={cadena} />
    </div>
  );
}
