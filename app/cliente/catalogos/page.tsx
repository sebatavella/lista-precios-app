import { createClient } from '@/lib/supabase/server';
import BotonVolver from '../components/BotonVolver';

export default async function CatalogosPage() {
  const supabase = await createClient();
  
  const { data: catalogos } = await supabase
    .from('catalogos_tecnicos')
    .select('*, categorias(nombre)')
    .eq('activo', true)
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <BotonVolver href="/cliente/home" />
      
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Catálogos Técnicos</h1>
        <p className="text-slate-500 text-sm mt-1">Descargá las fichas técnicas y brochures de nuestros productos.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalogos?.map(cat => (
          <div key={cat.id} className="card flex flex-col justify-between">
            <div>
              <div className="text-3xl mb-2">📄</div>
              <h2 className="font-semibold text-brand text-lg">{cat.nombre}</h2>
              {cat.descripcion && <p className="text-sm text-slate-500 mt-1 line-clamp-2">{cat.descripcion}</p>}
              {cat.categorias && <span className="inline-block mt-2 text-xs bg-slate-100 px-2 py-1 rounded text-slate-600">{cat.categorias.nombre}</span>}
            </div>
            <a 
              href={cat.archivo_url} 
              target="_blank" 
              rel="noopener noreferrer"
              className="btn-primary mt-4 w-full text-center text-sm"
            >
              📥 Descargar PDF
            </a>
          </div>
        ))}
        {(!catalogos || catalogos.length === 0) && (
          <div className="col-span-full text-center py-10 text-slate-500">
            No hay catálogos disponibles por el momento.
          </div>
        )}
      </div>
    </div>
  );
}