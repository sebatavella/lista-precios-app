// El valor de config.tomas_mostrar_nir es jsonb: puede venir como true/false o como texto
export function nirVisible(valor: unknown): boolean {
  if (valor === false || valor === 'false' || valor === '0' || valor === 0) return false;
  return true;
}

export const CAMPOS_TOMA = [
  'veh_marca', 'veh_modelo', 'caja_marca', 'caja_modelo', 'toma_linea', 'toma_aplic',
  'cod_nir', 'cod_alternativa', 'sku', 'cod_m', 'observaciones',
] as const;
export type CampoToma = typeof CAMPOS_TOMA[number];

const SKU_RE = /^\d{2}\.\d{3}\.\d{3}\.\d{3}$/;

// Acepta "18.121.120.034" o "18121120034". Devuelve { sku } (null si está vacío) o { error }.
export function normalizarSku(v: unknown): { sku: string | null } | { error: string } {
  const t = String(v ?? '').trim();
  if (!t) return { sku: null };
  if (SKU_RE.test(t)) return { sku: t };
  const d = t.replace(/\D/g, '');
  if (d.length === 11 && d === t.replace(/[\s.]/g, '')) return { sku: `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}.${d.slice(8)}` };
  return { error: `Código Hydrom inválido: "${t}" (formato 18.121.120.034)` };
}

// Limpia un registro recibido (trim, largo máximo, código Hydrom normalizado)
export function limpiarToma(raw: any): { ok: true; data: Record<CampoToma, string | null> } | { ok: false; error: string } {
  const data: any = {};
  for (const c of CAMPOS_TOMA) {
    const v = String(raw?.[c] ?? '').trim().slice(0, 500);
    data[c] = v === '' ? null : v;
  }
  const s = normalizarSku(data.sku);
  if ('error' in s) return { ok: false, error: s.error };
  data.sku = s.sku;
  if (!CAMPOS_TOMA.some(c => c !== 'sku' && data[c])) return { ok: false, error: 'El registro está vacío' };
  return { ok: true, data };
}
