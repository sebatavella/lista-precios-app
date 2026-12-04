import { createClient } from '@/lib/supabase/server';
import ReglasManager from './manager';
import { paginaSoloAdmin } from '@/lib/authz';

export default async function ReglasPage() {
  await paginaSoloAdmin();
  const supabase = await createClient();

  const { data: categorias } = await supabase
    .from('categorias')
    .select('id, nombre, parent_id')
    .order('nombre');

  const { data: grupos } = await supabase
    .from('grupos_descuento')
    .select('id, nombre, activo, grupo_categorias(categoria_id)')
    .order('nombre');

  const { data: reglas } = await supabase
    .from('reglas_descuento')
    .select('id, nombre, grupo_id, origen, cantidad_minima, descuento_pct')
    .order('cantidad_minima');

  return (
    <div className="space-y-4 max-w-5xl">
      <h1 className="text-2xl font-semibold">Reglas de descuento por cantidad</h1>
      <p className="text-sm text-slate-500">
        Cada grupo reúne categorías (las subcategorías entran solas). Las unidades del pedido se suman entre todas las
        categorías del grupo y se aplica el mayor escalón alcanzado. Nacional = productos en pesos, Importado = productos en dólares.
        Cada cliente recibe los grupos que se le activan en Clientes.
      </p>
      <ReglasManager categorias={categorias ?? []} grupos={grupos ?? []} reglas={reglas ?? []} />
    </div>
  );
}
