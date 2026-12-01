import { createClient } from '@/lib/supabase/server';
import ReglasManager from './manager';
import { paginaSoloAdmin } from '@/lib/authz';

export default async function ReglasPage() {
  await paginaSoloAdmin();
  const supabase = await createClient();
  
  const { data: categorias } = await supabase
    .from('categorias')
    .select('id, nombre')
    .is('parent_id', null)
    .order('nombre');

  const { data: reglas } = await supabase
    .from('reglas_descuento')
    .select('*, categorias(nombre)')
    .order('categoria_raiz_id')
    .order('origen')
    .order('cantidad_minima');

  return (
    <div className="space-y-4 max-w-5xl">
      <h1 className="text-2xl font-semibold">Reglas de descuento por cantidad</h1>
      <ReglasManager 
        reglasIniciales={reglas ?? []} 
        categorias={categorias ?? []} 
      />
    </div>
  );
}