import { createClient } from '@/lib/supabase/server';
import CategoriasManager, { type Cat } from './manager';

export default async function CategoriasPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('categorias')
    .select('id, nombre, parent_id, orden, imagen_url, color, configurador')
    .order('orden')
    .order('nombre');

  const categorias = (data ?? []) as Cat[];

  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="text-2xl font-semibold">Categorías</h1>
      <CategoriasManager categoriasIniciales={categorias} />
    </div>
  );
}