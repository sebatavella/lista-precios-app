import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { Search } from 'lucide-react';
import BotonVolver from '../components/BotonVolver';

export default async function ListaHomePage({
  searchParams
}: { searchParams: Promise<{ q?: string }> }) {
  const supabase = await createClient();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';

  const { data: categorias } = await supabase
    .from('categorias')
    .select(`
      id, 
      nombre, 
      imagen_url,
      color,
      hijos:categorias!parent_id(id)
    `)
    .is('parent_id', null)
    .order('orden');

  return (
    <div className="space-y-6">
      <BotonVolver href="/cliente/home" />

      {/* Buscador Global */}
      <div className="card flex gap-2 items-center p-2">
        <Search className="text-slate-400 ml-2" size={20} />
        <form action="/cliente/lista/buscar" className="flex-1 flex gap-2">
          <input 
            name="q" 
            defaultValue={q}
            placeholder="Buscar por SKU, nombre o tipo..." 
            className="w-full bg-transparent outline-none text-sm px-2"
          />
          <button type="submit" className="btn-primary py-1">Buscar</button>
        </form>
      </div>

      <h1 className="text-2xl font-semibold text-slate-800">Lista de Precios</h1>

      {/* Grilla grande de categorías con fotos y colores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {categorias?.map(cat => (
          <Link 
            key={cat.id} 
            href={`/cliente/lista/categoria/${cat.id}`}
            className="card hover:shadow-md transition-shadow group flex flex-col overflow-hidden"
            style={{ borderTop: `4px solid ${cat.color || '#1e40af'}` }}
          >
            {/* Foto de la categoría */}
            <div className="h-40 w-full bg-white flex items-center justify-center overflow-hidden">
              {cat.imagen_url ? (
                <img src={cat.imagen_url} alt={cat.nombre} className="w-full h-full object-contain group-hover:scale-105 transition-transform" />
              ) : (
                <span className="text-4xl bg-slate-100 w-full h-full flex items-center justify-center">📦</span>
              )}
            </div>
            
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <h2 className="font-semibold text-brand group-hover:underline text-lg leading-tight">
                  {cat.nombre}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {cat.hijos?.length ? `${cat.hijos.length} subcategorías` : 'Ver productos'}
                </p>
              </div>
              <div className="text-right text-sm font-medium mt-4" style={{ color: cat.color || '#1e40af' }}>
                Ver sección →
              </div>
            </div>
          </Link>
        ))}
        {(!categorias || categorias.length === 0) && (
          <p className="col-span-full text-slate-500">
            No hay categorías cargadas todavía.
          </p>
        )}
      </div>
    </div>
  );
}