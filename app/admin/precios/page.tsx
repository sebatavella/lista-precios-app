import { createAdminClient } from '@/lib/supabase/admin';
import { paginaSoloAdmin } from '@/lib/authz';
import { grupoEfectivo, traerTodos } from '@/lib/precios';
import PreciosManager from './manager';

export const dynamic = 'force-dynamic';

export default async function PreciosPage() {
  await paginaSoloAdmin();
  const admin = createAdminClient();

  const [grupos, aumentos, categorias, productos] = await Promise.all([
    traerTodos(admin, 'grupos_aumento', 'id, nombre', 'nombre'),
    admin.from('aumentos').select('id, grupo_id, fecha, factor, nota, productos_afectados, revertido_at, created_at').order('created_at', { ascending: false }).limit(300).then(r => r.data ?? []),
    traerTodos(admin, 'categorias', 'id, nombre, parent_id, grupo_aumento_id, grupo_aumento_usd_id', 'nombre'),
    traerTodos(admin, 'productos', 'categoria_id, moneda, grupo_aumento_id, activo', 'sku'),
  ]);

  // Productos activos por grupo (con el grupo heredado de la categoría) y los que quedaron sin grupo
  const porId = new Map(categorias.map((c: any) => [c.id, c]));
  const cuenta: Record<string, number> = {};
  let sinGrupo = 0;
  for (const p of productos) {
    if (!p.activo) continue;
    const g = grupoEfectivo(p, porId);
    if (g) cuenta[g] = (cuenta[g] ?? 0) + 1; else sinGrupo++;
  }

  return (
    <div className="space-y-4 max-w-6xl">
      <h1 className="text-2xl font-semibold">Precios: aumentos por grupo</h1>
      <p className="text-sm text-slate-500">
        Cada grupo reúne los productos que aumentan juntos (como las filas de la hoja "Aumentos"). Un aumento multiplica el precio actual
        por el factor (1,06 = +6%), queda registrado y se puede revertir. Antes de aplicarlo ves la vista previa.
        El grupo se asigna por categoría (las subcategorías heredan) y, si hace falta, por producto.
      </p>
      <PreciosManager
        grupos={grupos} aumentos={aumentos as any} categorias={categorias} cuenta={cuenta} sinGrupo={sinGrupo}
      />
    </div>
  );
}
