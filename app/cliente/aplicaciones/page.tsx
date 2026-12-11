import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import Link from 'next/link';
import { Search } from 'lucide-react';
import BotonVolver from '../components/BotonVolver';
import { registrarBusqueda } from '@/lib/busquedaLog';
import { formatMoney, etiquetaPrecioLista } from '@/lib/utils';
import AgregarCarritoBoton from '../components/AgregarCarritoBoton';
import ConsultarWhatsAppBoton from '../components/ConsultarWhatsAppBoton';

// Guía de aplicaciones: se busca por marca del equipo (Fiat, John Deere...) y modelo, y se ve qué producto usa.
const FAMILIAS_ORDEN = ['Bombas', 'Direcciones hidrostáticas', 'Motores orbitales', 'Válvulas de comando'];

type Ap = { id: string; marca: string; familia: string; grupo: string | null; tipo: string | null; modelos: string | null; descripcion: string | null; sku: string; orden: number };

export default async function AplicacionesPage({
  searchParams,
}: { searchParams: Promise<{ marca?: string; familia?: string; q?: string }> }) {
  const sp = await searchParams;
  const marca = sp.marca?.trim() ?? '';
  const q = (sp.q?.trim() ?? '').replace(/[,()%*\\]/g, ' ').trim();

  // La guía se lee en el servidor; el precio sale siempre del producto (nunca de la guía)
  const admin = createAdminClient();
  const { data: todas } = await admin.from('aplicaciones').select('marca, familia').order('marca');
  const marcas = Array.from(new Set((todas ?? []).map(a => a.marca))).sort((a, b) => a.localeCompare(b, 'es'));
  const { data: logosData } = await admin.from('aplicaciones_marcas').select('marca, logo_url');
  const logos = new Map((logosData ?? []).filter(l => l.logo_url).map(l => [l.marca, l.logo_url as string]));
  const cuentaMarca = (m: string) => (todas ?? []).filter(a => a.marca === m).length;

  const modoBusqueda = !!q;
  const modoMarca = !modoBusqueda && !!marca;
  const familiasMarca = modoMarca
    ? FAMILIAS_ORDEN.filter(f => (todas ?? []).some(a => a.marca === marca && a.familia === f))
    : [];
  const familia = modoMarca ? (familiasMarca.includes(sp.familia ?? '') ? sp.familia! : familiasMarca[0] ?? '') : '';

  let filas: Ap[] = [];
  if (modoBusqueda) {
    const { data } = await admin.from('aplicaciones').select('*')
      .or(`modelos.ilike.%${q}%,descripcion.ilike.%${q}%,marca.ilike.%${q}%,sku.ilike.%${q}%`)
      .order('marca').order('orden').limit(200);
    filas = (data ?? []) as Ap[];
  } else if (modoMarca && familia) {
    const { data } = await admin.from('aplicaciones').select('*')
      .eq('marca', marca).eq('familia', familia).order('orden');
    filas = (data ?? []) as Ap[];
  }

  // Productos de esas filas (por código)
  const supabase = await createClient();
  if (modoBusqueda) {
    const { data: { user } } = await supabase.auth.getUser();
    await registrarBusqueda(user?.id, q, 'aplicaciones', filas.length);
  }
  const skus = Array.from(new Set(filas.map(f => f.sku)));
  const { data: prods } = skus.length
    ? await supabase.from('productos').select('*').eq('activo', true).in('sku', skus)
    : { data: [] as any[] };
  const porSku = new Map((prods ?? []).map((p: any) => [p.sku, p]));

  // Agrupar por "grupo" (G1A, G1B...) dentro de la marca/familia
  const grupos = new Map<string, Ap[]>();
  for (const f of filas) {
    const clave = modoBusqueda ? f.marca : (f.grupo ?? '');
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave)!.push(f);
  }

  const hrefMarca = (m: string) => `/cliente/aplicaciones?marca=${encodeURIComponent(m)}`;

  return (
    <div className="space-y-5">
      <BotonVolver href="/cliente/lista" />
      <div>
        <h1 className="text-2xl font-semibold">Buscar por aplicación</h1>
        <p className="text-sm text-slate-500">Elegí la marca del equipo, o buscá directo por modelo, y mirá qué producto lleva.</p>
      </div>

      <div className="card flex gap-2 items-center p-2">
        <Search className="text-slate-400 ml-2" size={20} />
        <form action="/cliente/aplicaciones" className="flex-1 flex gap-2">
          <input name="q" defaultValue={q} placeholder="Modelo, marca o código (ej: 980, TM 7000, 7.102.072.032)" className="w-full bg-transparent outline-none text-sm px-2" />
          <button type="submit" className="btn-primary py-1">Buscar</button>
        </form>
      </div>

      {/* Botones de marcas */}
      <div className="flex flex-wrap gap-2">
        {marcas.map(m => {
          const activa = modoMarca && marca === m;
          const logo = logos.get(m);
          return (
            <Link key={m} href={hrefMarca(m)} title={m}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg border transition-colors ${logo ? 'w-28 h-20 px-2 py-1.5' : 'px-4 py-2'} ${activa ? 'bg-brand text-white border-brand' : 'bg-white border-slate-200 hover:border-brand hover:text-brand'}`}>
              {logo && (
                <span className={`flex-1 flex items-center justify-center w-full min-h-0 ${activa ? 'bg-white rounded px-1' : ''}`}>
                  <img src={logo} alt="" className="max-h-9 max-w-full object-contain" />
                </span>
              )}
              <span className={`text-xs font-medium text-center leading-tight ${logo ? 'line-clamp-1' : 'text-sm'}`}>{m}</span>
            </Link>
          );
        })}
        {marcas.length === 0 && <p className="text-sm text-slate-500">Todavía no hay una guía de aplicaciones cargada.</p>}
      </div>

      {/* Familias de la marca elegida */}
      {modoMarca && (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          {familiasMarca.map(f => (
            <Link key={f} href={`${hrefMarca(marca)}&familia=${encodeURIComponent(f)}`}
              className={`px-3 py-1.5 rounded-md text-sm ${f === familia ? 'bg-slate-800 text-white' : 'bg-white border border-slate-200 hover:bg-slate-50'}`}>
              {f}
            </Link>
          ))}
          {familiasMarca.length === 0 && <p className="text-sm text-slate-500">No hay aplicaciones cargadas para esa marca.</p>}
        </div>
      )}

      {modoBusqueda && (
        <p className="text-sm text-slate-500">
          {filas.length} resultado{filas.length === 1 ? '' : 's'} para "{q}"{filas.length >= 200 ? ' (mostrando los primeros 200)' : ''}.
        </p>
      )}

      {/* Resultados */}
      {Array.from(grupos.entries()).map(([clave, lista]) => (
        <div key={clave || 'sin-grupo'} className="space-y-2">
          {clave && <h2 className="text-sm font-semibold text-slate-600 uppercase tracking-wide">{clave}</h2>}
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-2 px-3">Equipo / modelos</th>
                  <th className="px-3">Tipo</th>
                  <th className="px-3">Producto</th>
                  <th className="px-3 text-right">Precio</th>
                  <th className="px-3"></th>
                </tr>
              </thead>
              <tbody>
                {lista.map(f => {
                  const p: any = porSku.get(f.sku);
                  const esBomba = f.familia === 'Bombas';
                  return (
                    <tr key={f.id} className="border-t border-slate-100 align-top">
                      <td className="py-2 px-3">
                        {modoBusqueda && <div className="text-[11px] font-semibold text-brand">{f.marca} · {f.familia}</div>}
                        <div className="font-medium text-slate-800">{f.modelos || '—'}</div>
                      </td>
                      <td className="px-3 text-xs text-slate-500">{f.tipo || ''}</td>
                      <td className="px-3">
                        <div className="font-mono text-xs text-slate-500">{f.sku}</div>
                        {f.descripcion && <div className="text-xs text-slate-700">{f.descripcion}</div>}
                        {p?.nombre && <div className="text-[11px] text-slate-400 line-clamp-1" title={p.nombre}>{p.nombre}</div>}
                      </td>
                      <td className="px-3 text-right whitespace-nowrap">
                        {p && p.precio_neto !== null ? (
                          <>
                            <div className="font-bold text-slate-900">{formatMoney(p.precio_neto, p.moneda)}</div>
                            <div className="text-[10px] text-slate-400 uppercase tracking-wider">{etiquetaPrecioLista(p)}</div>
                          </>
                        ) : (
                          <span className="text-xs text-amber-600">{p ? 'Consultar precio' : 'Consultar'}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {p ? (
                          p.precio_neto === null ? <ConsultarWhatsAppBoton producto={p} />
                          : esBomba
                            ? <Link href={`/cliente/lista/buscar?q=${encodeURIComponent(f.sku)}`} className="btn-ghost text-xs border border-slate-300 px-2 py-1.5">Ver</Link>
                            : <AgregarCarritoBoton producto={p} />
                        ) : (
                          <Link href={`/cliente/lista/buscar?q=${encodeURIComponent(f.sku)}`} className="btn-ghost text-xs border border-slate-300 px-2 py-1.5">Buscar</Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {modoBusqueda && filas.length === 0 && <div className="card text-center text-slate-400 py-8">No encontramos ese modelo en la guía. Probá con otra parte del nombre o buscá en la lista de precios.</div>}
      <p className="text-[11px] text-slate-400 border-t border-slate-100 pt-3">
        Las marcas, logos y nombres de equipos mencionados pertenecen a sus respectivos titulares y se muestran únicamente para indicar la aplicación (compatibilidad) de los productos Hydrom. Hydrom no es fabricante oficial ni está afiliado a dichas marcas. Verificá siempre el modelo y la configuración del equipo antes de comprar.
      </p>
    </div>
  );
}
