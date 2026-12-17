import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, puedeAccederAlPedido, alcanceVendedor } from '@/lib/authz';
import { formatMoney } from '@/lib/utils';
import { generarPedidoDesdeCotizacion, marcarCumplido, confirmarCotizacionEventual } from '../actions';
import BotonPdf from './BotonPdf';
import GenerarParcial from './GenerarParcial';
import EnviarAHydrom from './EnviarAHydrom';
import { redirect } from 'next/navigation';
import { pctDescuento, fmtPct } from '@/lib/descuento';
import AvisosDescuento from '@/app/components/AvisosDescuento';
import { avisosDePedido } from '@/lib/avisos-descuento';

export default async function CotizacionDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const actor = await getActor();
  if (!actor || !(await puedeAccederAlPedido(actor, id))) notFound();

  const admin = createAdminClient();
  const { data: c } = await admin
    .from('pedidos')
    .select('*, clientes(email, profiles(nombre)), vendedores(nombre), pedido_items(*)')
    .eq('id', id)
    .single();
  if (!c) notFound();

  const cli: any = Array.isArray(c.clientes) ? c.clientes[0] : c.clientes;
  const perfil: any = Array.isArray(cli?.profiles) ? cli.profiles[0] : cli?.profiles;
  const vend: any = Array.isArray(c.vendedores) ? c.vendedores[0] : c.vendedores;
  const esCotizacion = c.tipo_documento === 'cotizacion';
  // Puede enviar pedidos a Hydrom: el distribuidor titular o su administrador adicional
  const alcAct = actor.rol === 'vendedor' ? await alcanceVendedor(actor) : null;
  const esAdminAdicional = !!alcAct?.adminEmpresa && !!alcAct.distribuidorId;
  const puedeEnviarAHydrom = actor.activo && (actor.rol === 'distribuidor' || esAdminAdicional);
  const items: any[] = c.pedido_items ?? [];
  // Avisos de próximo escalón: con los descuentos del cliente del documento, mientras no esté cerrado
  const avisos = ['borrador', 'pendiente'].includes(c.estado) ? await avisosDePedido(c.cliente_id, items) : [];

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <Link href="/distribuidor/cotizaciones" className="text-sm text-slate-500 hover:underline">← Volver a cotizaciones</Link>
          <h1 className="text-2xl font-semibold mt-1">
            {esCotizacion ? 'Cotización' : 'Pedido'} #{c.numero}
          </h1>
        </div>
        <BotonPdf pedidoId={c.id} />
      </div>

      <div className="card grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        {c.es_eventual ? (
          <>
            <div><span className="text-slate-500">Cliente eventual:</span> {c.cliente_eventual_nombre || '—'}</div>
            <div><span className="text-slate-500">Contacto:</span> {c.cliente_eventual_contacto || '—'}</div>
            <div><span className="text-slate-500">Descuento:</span> {Number(c.descuento_eventual_pct ?? 0)}%</div>
          </>
        ) : (
          <>
            <div><span className="text-slate-500">Cliente:</span> {perfil?.nombre || cli?.email || '—'}</div>
            <div><span className="text-slate-500">Email:</span> {cli?.email || '—'}</div>
          </>
        )}
        <div><span className="text-slate-500">Fecha:</span> {new Date(c.created_at).toLocaleDateString('es-AR')}</div>
        <div><span className="text-slate-500">Estado:</span> <b className="uppercase">{c.estado}</b></div>
        {esCotizacion && c.fecha_vencimiento && (
          <div><span className="text-slate-500">Vigencia:</span> hasta el {new Date(c.fecha_vencimiento).toLocaleDateString('es-AR')}</div>
        )}
        {vend?.nombre && <div><span className="text-slate-500">Vendedor:</span> {vend.nombre}</div>}
        {c.notas && <div className="sm:col-span-2"><span className="text-slate-500">Notas:</span> {c.notas}</div>}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th className="py-2">SKU</th><th>Producto</th><th className="text-right">Cant.</th><th className="text-right">Precio neto</th><th className="text-right">Subtotal</th></tr>
          </thead>
          <tbody>
            {items.map(i => (
              <tr key={i.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs">{i.sku_snapshot}</td>
                <td>{i.nombre_snapshot}</td>
                <td className="text-right">{i.cantidad}</td>
                <td className="text-right">{formatMoney(i.precio_neto_con_dto_cant ?? i.precio_neto_snapshot, c.moneda)}</td>
                <td className="text-right">{formatMoney(i.subtotal_neto_linea, c.moneda)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <AvisosDescuento lista={avisos} className="mt-3" />

        <div className="mt-4 ml-auto w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Subtotal neto</span><span>{formatMoney(c.subtotal_neto_bruto, c.moneda)}</span></div>
          {Number(c.descuento_cliente_monto) > 0 && (
            <div className="flex justify-between"><span className="text-slate-500">Descuento ({fmtPct(pctDescuento(c.descuento_cliente_monto, c.subtotal_neto_bruto))}%)</span><span>-{formatMoney(c.descuento_cliente_monto, c.moneda)}</span></div>
          )}
          <div className="flex justify-between"><span className="text-slate-500">Subtotal con descuento</span><span>{formatMoney(c.subtotal_neto_final, c.moneda)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">IVA</span><span>{formatMoney(c.iva_monto, c.moneda)}</span></div>
          <div className="flex justify-between font-semibold text-base border-t pt-1"><span>Total</span><span>{formatMoney(c.total, c.moneda)}</span></div>
        </div>
      </div>

      {esCotizacion && c.es_eventual && c.estado === 'borrador' && (
        <div className="flex items-center gap-3">
          <form action={async () => { 'use server'; await confirmarCotizacionEventual(c.id); }}>
            <button className="btn-primary">Confirmar cotización</button>
          </form>
          <span className="text-xs text-slate-500">Confirmala cuando el cliente la acepte; después podés generar el pedido.</span>
        </div>
      )}

      {!esCotizacion && puedeEnviarAHydrom && c.estado === 'pendiente' && !String(c.notas ?? '').includes('Enviado a Hydrom') && items.length > 0 && (
        <EnviarAHydrom pedidoId={c.id} numero={c.numero} aNombreDistribuidor={esAdminAdicional}
          clienteNombre={c.es_eventual ? (c.cliente_eventual_nombre || 'cliente eventual') : (perfil?.nombre || cli?.email || 'cliente')}
          items={items.map(i => ({ producto_id: i.producto_id, cantidad: Number(i.cantidad) }))} />
      )}

      {esCotizacion && c.estado === 'confirmada' && (
        <div className="space-y-3">
          {items.length > 1 ? (
            <GenerarParcial cotizacionId={c.id} moneda={c.moneda}
              items={items.map(i => ({ id: i.id, sku: i.sku_snapshot, nombre: i.nombre_snapshot, cantidad: i.cantidad, subtotal: i.subtotal_neto_linea }))} />
          ) : (
            <form action={async () => { 'use server'; const nid = await generarPedidoDesdeCotizacion(c.id); redirect(`/distribuidor/cotizaciones/${nid}`); }}>
              <button className="btn-primary">Generar Pedido</button>
            </form>
          )}
          <form action={async () => { 'use server'; await marcarCumplido(c.id); }}>
            <button className="btn-ghost border">Marcar Cumplido</button>
          </form>
        </div>
      )}
    </div>
  );
}
