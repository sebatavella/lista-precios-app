import { createClient } from '@/lib/supabase/server';
import { paginaSoloAdmin } from '@/lib/authz';
import { formatMoney } from '@/lib/utils';
import Link from 'next/link';
import SubirFoto from './SubirFoto';
import EditarProducto from './EditarProducto';

export default async function AdminProductosPage({
  searchParams
}: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await paginaSoloAdmin();
  const supabase = await createClient();
  const sp = await searchParams;
  // Se quitan , ( ) % porque rompen el filtro de búsqueda de Supabase
  const q = (sp.q ?? '').replace(/[,()%]/g, ' ').trim();
  const page = Math.max(1, Math.floor(Number(sp.page ?? '1')) || 1);
  const pageSize = 50;

  // 1. Buscar el total de productos (para paginar)
  let countQuery = supabase.from('productos').select('*', { count: 'exact', head: true }).eq('activo', true);
  if (q) {
    countQuery = countQuery.or(`sku.ilike.%${q}%,nombre.ilike.%${q}%,tipo.ilike.%${q}%`);
  }
  const { count } = await countQuery;
  const totalPages = Math.ceil((count ?? 0) / pageSize);

  // 2. Traer los productos de la página actual
  let query = supabase
    .from('productos')
    .select('*, categorias(nombre)')
    .eq('activo', true)
    .order('sku')
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (q) {
    query = query.or(`sku.ilike.%${q}%,nombre.ilike.%${q}%,tipo.ilike.%${q}%`);
  }

  const { data: productos } = await query;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Productos ({count ?? 0})</h1>
        <Link href="/admin/productos/importar" className="btn-primary">Importar CSV/Excel</Link>
      </div>

      <form className="flex gap-2">
        <input name="q" defaultValue={q} className="input max-w-sm"
               placeholder="Buscar por SKU, nombre o tipo..." />
        <button type="submit" className="btn-ghost">Buscar</button>
        {q && <Link href="/admin/productos" className="btn-ghost">Limpiar</Link>}
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="py-2 w-24">Foto</th>
              <th>SKU</th>
              <th>Nombre</th>
              <th>Categoría</th>
              <th>Tipo</th>
              <th>Origen</th>
              <th>Moneda</th>
              <th className="text-right">Precio de lista</th>
              <th className="text-right">Acciones</th> {/* <-- COLUMNA AGREGADA */}
            </tr>
          </thead>
          <tbody>
            {productos?.map(p => (
              <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="py-2">
                  <SubirFoto productoId={p.id} fotoActual={p.imagen_url} />
                </td>
                <td className="font-mono text-xs">{p.sku}</td>
                <td>
                  <div className="font-medium text-slate-800 line-clamp-1" title={p.nombre}>{p.nombre}</div>
                  {p.descripcion && <div className="text-[10px] text-slate-400 line-clamp-1">{p.descripcion}</div>}
                </td>
                <td className="text-xs text-slate-500">{p.categorias?.nombre ?? '—'}</td>
                <td className="text-xs">{p.tipo ?? '—'}</td>
                <td>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                    p.origen === 'Nacional' ? 'bg-blue-100 text-blue-700' :
                    p.origen === 'Importado' ? 'bg-orange-100 text-orange-700' :
                    'bg-slate-100 text-slate-600'
                  }`}>
                    {p.origen || 'Indistinto'}
                  </span>
                </td>
                <td className="text-xs">{p.moneda}</td>
                <td className="text-right font-medium">
                  {p.precio_neto === null ? <span className="text-amber-600 text-xs">Consultar</span> : formatMoney(p.precio_neto, p.moneda)}
                </td>
                <td className="text-right">
                  <EditarProducto producto={p} /> {/* <-- BOTÓN DE EDITAR */}
                </td>
              </tr>
            ))}
            {(!productos || productos.length === 0) && (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400"> {/* <-- colSpan a 9 */}
                  No se encontraron productos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Página {page} de {totalPages}</span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={`/admin/productos?q=${encodeURIComponent(q)}&page=${page - 1}`} className="btn-ghost">← Anterior</Link>
            )}
            {page < totalPages && (
              <Link href={`/admin/productos?q=${encodeURIComponent(q)}&page=${page + 1}`} className="btn-ghost">Siguiente →</Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}