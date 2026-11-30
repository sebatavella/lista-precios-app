import { createClient } from '@/lib/supabase/server';
import CatalogosManager from './manager';

export default async function AdminCatalogosPage() {
  const supabase = await createClient();
  
  const [{ data: catalogos }, { data: categorias }] = await Promise.all([
    supabase.from('catalogos_tecnicos').select('*, categorias(nombre)').order('created_at', { ascending: false }),
    supabase.from('categorias').select('id, nombre').is('parent_id', null).order('nombre')
  ]);

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className="text-2xl font-semibold">Catálogos Técnicos</h1>
      <p className="text-sm text-slate-500">Subí los brochures en PDF para que los clientes puedan descargarlos.</p>
      <CatalogosManager 
        catalogosIniciales={catalogos ?? []} 
        categorias={categorias ?? []} 
      />
    </div>
  );
}