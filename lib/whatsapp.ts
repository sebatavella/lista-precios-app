import type { ResultadoCalculo } from './types';

export function armarMensajePedido(
  numeroPedido: number,
  calculo: ResultadoCalculo,
  nombreCliente: string
): string {
  const { moneda, items, subtotal_neto_bruto, descuento_cliente_monto, descuento_cliente_pct, subtotal_neto_final, iva_monto, total } = calculo;
  
  const fmt = (n: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(n);

  const lineas = items.map(i => {
    const dto = i.descuento_cantidad_pct > 0 ? ` (dto ${i.descuento_cantidad_pct}%)` : '';
    return `• ${i.cantidad} x ${i.nombre} [${i.sku}] — ${fmt(i.subtotal_neto_linea)}${dto}`;
  });

  // Agrupamos el IVA por alícuota
  const ivasPorAlícuota: Record<string, number> = {};
  items.forEach(i => {
    const base = i.subtotal_neto_linea * (1 - descuento_cliente_pct / 100);
    const ivaMonto = base * (i.iva_pct_snapshot / 100);
    const key = `IVA ${i.iva_pct_snapshot}%`;
    ivasPorAlícuota[key] = (ivasPorAlícuota[key] || 0) + ivaMonto;
  });

  const lineasIva = Object.entries(ivasPorAlícuota).map(
    ([label, monto]) => `${label}: ${fmt(monto)}`
  );

  return [
    `*Pedido #${numeroPedido}*`,
    `Cliente: ${nombreCliente}`,
    `Moneda: ${moneda}`,
    '',
    '*Detalle:*',
    ...lineas,
    '',
    `Subtotal Neto: ${fmt(subtotal_neto_bruto)}`,
    descuento_cliente_monto > 0
      ? `Descuento cliente (${descuento_cliente_pct}%): -${fmt(descuento_cliente_monto)}`
      : null,
    `Subtotal con Descuento: ${fmt(subtotal_neto_final)}`,
    ...lineasIva,
    `*TOTAL FINAL: ${fmt(total)}*`,
    '',
    '_Pedido sujeto a confirmación de stock._'
  ].filter(Boolean).join('\n');
}

export function linkWhatsApp(telefono: string, mensaje: string) {
  const tel = telefono.replace(/\D/g, '');
  return `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`;
}