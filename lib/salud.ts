import { createAdminClient } from '@/lib/supabase/admin';
import { hoyArgentina } from '@/lib/suplencias';

// Mejoras de CRM 1 y 2: clasificación ABC, frecuencia de contacto y clientes que se enfrían.
// Se calcula en el momento sobre toda la cartera activa (unos cientos de fichas).

export type Categoria = 'A' | 'B' | 'C';
// Días entre contactos efectivos (visita o contacto a distancia) según la categoría. A revisar con el coordinador.
export const FRECUENCIA_DIAS: Record<Categoria, number> = { A: 15, B: 30, C: 60 };
// Cortes de la curva ABC sobre lo facturado en 12 meses: A hasta el 80 % acumulado, B hasta el 95 %
const CORTE_A = 0.8, CORTE_B = 0.95;

export type Salud = {
  categoria: Categoria;
  categoria_auto: Categoria;
  manual: boolean;
  frecuencia: number;
  ultimo_contacto: string | null;
  dias_sin_contacto: number | null;
  atraso: number;                 // días de atraso respecto de la frecuencia (0 = al día)
  enfriando: null | { dias_sin_compra: number; ritmo: number; ultima_compra: string };
};

const dias = (desde: string, hasta: string) =>
  Math.round((Date.parse(hasta + 'T12:00:00Z') - Date.parse(desde + 'T12:00:00Z')) / 864e5);

export async function saludCartera(): Promise<Map<string, Salud>> {
  const admin = createAdminClient();
  const hoy = hoyArgentina();
  const [{ data: cuentas }, { data: bej }, { data: ug }, { data: fcs }] = await Promise.all([
    admin.from('cuentas').select('id, categoria_manual').eq('activo', true),
    admin.from('bej_clientes').select('cuenta_id, neto_12m, neto_anio_ant'),
    admin.from('cuentas_ultima_gestion').select('cuenta_id, ultimo_contacto'),
    admin.from('bej_facturas').select('cuenta_id, tipo, fecha').in('tipo', ['FC', 'FCE']),
  ]);

  // ABC por facturado 12 meses (Hydrom + Prueba)
  const venta = new Map<string, number>();
  for (const b of bej ?? []) if (b.cuenta_id) venta.set(b.cuenta_id, (venta.get(b.cuenta_id) ?? 0) + Number(b.neto_12m ?? 0));
  const total = Array.from(venta.values()).reduce((a, v) => a + Math.max(0, v), 0);
  const auto = new Map<string, Categoria>();
  let acum = 0;
  for (const [id, v] of Array.from(venta.entries()).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])) {
    const antes = total > 0 ? acum / total : 1;   // la que cruza el corte todavía entra en la categoría
    auto.set(id, antes < CORTE_A ? 'A' : antes < CORTE_B ? 'B' : 'C');
    acum += v;
  }

  // Ritmo de compra: días promedio entre facturas (con al menos 3) y días desde la última
  const fechas = new Map<string, string[]>();
  for (const f of fcs ?? []) if (f.cuenta_id && f.fecha) (fechas.get(f.cuenta_id) ?? fechas.set(f.cuenta_id, []).get(f.cuenta_id)!).push(f.fecha);

  const ultimo = new Map((ug ?? []).map((u: any) => [u.cuenta_id as string, u.ultimo_contacto as string | null]));
  const res = new Map<string, Salud>();
  for (const c of cuentas ?? []) {
    const categoria_auto = auto.get(c.id) ?? 'C';
    const categoria = (c.categoria_manual as Categoria | null) ?? categoria_auto;
    const frecuencia = FRECUENCIA_DIAS[categoria];
    const uc = ultimo.get(c.id) ?? null;
    const dsc = uc ? dias(uc, hoy) : null;
    let enfriando: Salud['enfriando'] = null;
    const fs = Array.from(new Set(fechas.get(c.id) ?? [])).sort();
    if (fs.length >= 3) {
      const ritmo = Math.round(dias(fs[0], fs[fs.length - 1]) / (fs.length - 1));
      const sin = dias(fs[fs.length - 1], hoy);
      // Se enfría: pasó más del doble de su ritmo y al menos 45 días sin comprar
      if (ritmo > 0 && sin > Math.max(2 * ritmo, 45)) enfriando = { dias_sin_compra: sin, ritmo, ultima_compra: fs[fs.length - 1] };
    }
    res.set(c.id, {
      categoria, categoria_auto, manual: !!c.categoria_manual, frecuencia,
      ultimo_contacto: uc, dias_sin_contacto: dsc,
      atraso: dsc === null ? frecuencia : Math.max(0, dsc - frecuencia),
      enfriando,
    });
  }
  return res;
}
