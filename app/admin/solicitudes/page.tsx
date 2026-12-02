import { createAdminClient } from '@/lib/supabase/admin';
import { paginaSoloAdmin } from '@/lib/authz';
import SolicitudesManager, { type Grupo, type CatOpt } from './manager';

export const dynamic = 'force-dynamic';

export default async function SolicitudesPage() {
  await paginaSoloAdmin();
  const admin = createAdminClient();

  const [{ data: filas }, { data: cats }, { data: hist }] = await Promise.all([
    admin.from('solicitudes_configurador')
      .select('id, configurador, codigo, created_at, clientes(email, profiles(nombre))')
      .eq('estado', 'pendiente').order('created_at'),
    admin.from('categorias').select('id, nombre, parent_id').order('nombre'),
    admin.from('solicitudes_configurador')
      .select('configurador, codigo, estado, resuelta_at, productos(sku, precio_neto, moneda)')
      .neq('estado', 'pendiente').order('resuelta_at', { ascending: false }).limit(40),
  ]);

  const mapa = new Map<string, Grupo>();
  for (const f of (filas ?? []) as any[]) {
    const k = `${f.configurador}|${f.codigo}`;
    const g: Grupo = mapa.get(k) ?? { configurador: f.configurador, codigo: f.codigo, primera: f.created_at, clientes: [] };
    g.clientes.push(f.clientes?.profiles?.nombre || f.clientes?.email || 'Cliente');
    mapa.set(k, g);
  }
  const grupos = [...mapa.values()].sort((a, b) => b.clientes.length - a.clientes.length);

  const porId = new Map<string, any>((cats ?? []).map((c: any) => [c.id, c] as [string, any]));
  const opciones: CatOpt[] = (cats ?? []).map((c: any) => ({
    id: c.id,
    nombre: c.parent_id && porId.get(c.parent_id) ? `${porId.get(c.parent_id).nombre} / ${c.nombre}` : c.nombre,
  })).sort((a, b) => a.nombre.localeCompare(b.nombre));

  const historial = ((hist ?? []) as any[]).reduce((acc: any[], h) => {
    if (!acc.find(x => x.codigo === h.codigo && x.configurador === h.configurador)) acc.push(h);
    return acc;
  }, []);

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h1 className="text-2xl font-semibold">Solicitudes de configurador</h1>
        <a href="/api/solicitudes-configurador/export" download className="btn-ghost border border-slate-300 text-sm">
          📥 Bajar resueltas (CSV)
        </a>
      </div>
      <p className="text-sm text-slate-500">
        Combinaciones que los clientes armaron y no están en la lista. Al cargar SKU y precio se crea (o se actualiza) el producto
        y se avisa por mail a quienes la pidieron. Para que la próxima importación completa no la pise ni la desactive,
        agregá el SKU y el código en la planilla (pestaña CONFIGURADOR y listas de precios).
      </p>
      <SolicitudesManager grupos={grupos} categorias={opciones} historial={historial} />
    </div>
  );
}
