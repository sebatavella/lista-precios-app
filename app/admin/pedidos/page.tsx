import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatMoney } from '@/lib/utils';
import Link from 'next/link';
import { filtrarDocs } from '@/lib/filtroDocs';

export default async function AdminPedidosPage({
  searchParams
}: { searchParams: Promise<{ estado?: string; q?: string; desde?: string; hasta?: string; vendedor?: string; sin_atender?: string }> }) {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const sp = await searchParams;
  const estadoFiltro = sp.estado || 'pendiente';
  const q = sp.q || '';
  const desde = sp.desde || '';
  const hasta = sp.hasta || '';
  const vendedorFiltro = sp.vendedor || '';
  const soloSinAtender = sp.sin_atender === '1';
  // Un pedido pendiente que lleva más de estas horas sin respuesta se marca como "sin atender"
  const HORAS_ALERTA = 24;
  const limiteAlerta = new Date(Date.now() - HORAS_ALERTA * 3600 * 1000).toISOString();

  // 1. Obtenemos los IDs de los clientes directos (sin distribuidor)
  const { data: clientesDirectos } = await admin
    .from('clientes')
    .select('id')
    .is('distribuidor_id', null);

  const idsDirectos = clientesDirectos?.map(c => c.id) || [];

  let query = admin
    .from('pedidos')
    .select('*, clientes(email, profiles(nombre)), vendedores(nombre)')
    .eq('tipo_documento', 'pedido')
    .in('cliente_id', idsDirectos) // <-- FILTRO CLAVE
    .or('es_eventual.eq.false,eventual_distribuidor_id.is.null')
    .order('created_at', { ascending: false })
    .limit(q && isNaN(Number(q)) ? 400 : 100);

  if (soloSinAtender) {
    query = query.eq('estado', 'pendiente').lte('created_at', limiteAlerta);
  } else if (estadoFiltro !== 'todos') {
    query = query.eq('estado', estadoFiltro);
  }
  if (vendedorFiltro === 'ninguno') query = query.is('vendedor_id', null);
  else if (vendedorFiltro) query = query.eq('vendedor_id', vendedorFiltro);

  if (q) {
    if (!isNaN(Number(q))) {
      query = query.eq('numero', Number(q));
    }
    // Si no es un número, se busca por nombre o email del cliente después de traer los pedidos
  }

  if (desde) query = query.gte('created_at', desde);
  if (hasta) query = query.lte('created_at', hasta + 'T23:59:59');

  const { data: pedidosTraidos } = await query;
  const pedidos = q && isNaN(Number(q)) ? filtrarDocs(pedidosTraidos ?? [], { q }) : pedidosTraidos;

  // Vendedores de Hydrom (para el filtro) y cuántos pedidos pendientes llevan demasiado sin respuesta
  const { data: vendedores } = await admin
    .from('vendedores')
    .select('id, nombre')
    .is('distribuidor_id', null)
    .order('nombre');
  const { count: cantSinAtender } = await admin
    .from('pedidos')
    .select('id', { count: 'exact', head: true })
    .eq('tipo_documento', 'pedido')
    .in('cliente_id', idsDirectos)
    .eq('es_eventual', false)
    .eq('estado', 'pendiente')
    .lte('created_at', limiteAlerta);

  const antiguedad = (iso: string) => {
    const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
  };
  const qs = (extra: Record<string, string>) => {
    const base: Record<string, string> = { estado: estadoFiltro, q, desde, hasta, vendedor: vendedorFiltro, ...extra };
    return '?' + Object.entries(base).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">Pedidos Directos (Hydrom)</h1>
        <div className="flex gap-2 text-sm">
          {['pendiente', 'confirmado_vendedor', 'cargado', 'confirmado', 'rechazado', 'todos'].map(e => (
            <Link 
              key={e} 
              href={`/admin/pedidos${qs({ estado: e, sin_atender: '' })}`}
              className={`px-3 py-1.5 rounded-md capitalize ${estadoFiltro === e ? 'bg-brand text-white' : 'bg-white border border-slate-200 hover:bg-slate-50'}`}
            >
              {e === 'confirmado_vendedor' ? 'a cargar' : e}
            </Link>
          ))}
        </div>
      </div>

      {!!cantSinAtender && (
        <div className="rounded-md border border-red-200 bg-red-50 text-red-800 px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>
            ⚠️ <b>{cantSinAtender}</b> pedido{cantSinAtender === 1 ? '' : 's'} pendiente{cantSinAtender === 1 ? '' : 's'} sin atender hace más de {HORAS_ALERTA} horas.
          </span>
          {soloSinAtender
            ? <Link href="/admin/pedidos?estado=pendiente" className="underline font-medium">Ver todos los pendientes</Link>
            : <Link href="/admin/pedidos?estado=pendiente&sin_atender=1" className="underline font-medium">Ver cuáles son</Link>}
        </div>
      )}

      <form className="card grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="text-xs font-medium text-slate-500">Buscar (N° o cliente)</label>
          <input name="q" defaultValue={q} placeholder="Ej: 123" className="input text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Vendedor</label>
          <select name="vendedor" defaultValue={vendedorFiltro} className="input text-sm">
            <option value="">Todos</option>
            <option value="ninguno">Sin vendedor</option>
            {vendedores?.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Desde</label>
          <input name="desde" type="date" defaultValue={desde} className="input text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Hasta</label>
          <input name="hasta" type="date" defaultValue={hasta} className="input text-sm" />
        </div>
        <div className="flex gap-2">
          <input type="hidden" name="estado" value={estadoFiltro} />
          <button type="submit" className="btn-primary w-full">Filtrar</button>
          {soloSinAtender && <input type="hidden" name="sin_atender" value="1" />}
          <Link href={`/admin/pedidos?estado=${estadoFiltro}`} className="btn-ghost">Limpiar</Link>
        </div>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="py-2">#</th>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Vendedor</th>
              <th>Moneda</th>
              <th className="text-right">Total</th>
              <th>Estado</th>
              <th>Espera</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pedidos?.map(p => (
              <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="py-2 font-mono text-xs">#{p.numero}</td>
                <td>{new Date(p.created_at).toLocaleDateString('es-AR')}</td>
                <td>{p.es_eventual ? <>{p.cliente_eventual_nombre} <span className="text-xs text-slate-400">(eventual)</span></> : (p.clientes?.profiles?.nombre || p.clientes?.email)}</td>
                <td>{p.vendedores?.nombre || '—'}</td>
                <td>{p.moneda}</td>
                <td className="text-right font-medium">{formatMoney(p.total, p.moneda)}</td>
                <td>
                  <span className={`text-xs font-medium uppercase ${
                    p.estado === 'pendiente' ? 'text-amber-600' :
                    p.estado === 'confirmado' || p.estado === 'cargado' ? 'text-green-600' :
                    p.estado === 'confirmado_vendedor' ? 'text-blue-600' :
                    'text-red-600'
                  }`}>
                    {p.estado === 'confirmado_vendedor' ? 'a cargar' : p.estado}
                  </span>
                </td>
                <td className={p.estado === 'pendiente' ? (p.created_at <= limiteAlerta ? 'text-red-600 font-medium' : 'text-slate-500') : 'text-slate-300'}>
                  {p.estado === 'pendiente' ? antiguedad(p.created_at) : '—'}
                </td>
                <td className="text-right">
                  <Link href={`/admin/pedidos/${p.id}`} className="text-brand hover:underline text-xs">
                    Ver detalle
                  </Link>
                </td>
              </tr>
            ))}
            {(!pedidos || pedidos.length === 0) && (
              <tr><td colSpan={9} className="py-8 text-center text-slate-400">No hay pedidos que coincidan.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}