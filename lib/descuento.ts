// El pedido guarda solo el monto del descuento del cliente: el porcentaje se deduce del subtotal bruto.
export function pctDescuento(monto: number | string | null | undefined, bruto: number | string | null | undefined): number {
  const b = Number(bruto ?? 0);
  const m = Number(monto ?? 0);
  return b > 0 ? (m / b) * 100 : 0;
}

// "12,5" / "10" — hasta 2 decimales, sin ceros de más
export function fmtPct(p: number): string {
  return String(Number(p.toFixed(2))).replace('.', ',');
}

const r2 = (n: number) => Math.round(n * 100) / 100;

// Recalcula los totales de un conjunto de ítems manteniendo el descuento del cliente (en %)
export function totalesDeItems(items: any[], dtoPct: number) {
  const bruto = r2(items.reduce((a, i) => a + Number(i.subtotal_neto_linea), 0));
  const dto = r2(bruto * (dtoPct / 100));
  const final = r2(bruto - dto);
  const iva = r2(items.reduce((a, i) => a + r2(Number(i.subtotal_neto_linea) * (1 - dtoPct / 100) * (Number(i.iva_pct_snapshot) / 100)), 0));
  return { subtotal_neto_bruto: bruto, descuento_cliente_monto: dto, subtotal_neto_final: final, iva_monto: iva, total: r2(final + iva) };
}
