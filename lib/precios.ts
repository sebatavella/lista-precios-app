// Cálculo de precios: grupos de aumento y (más adelante) precio por costo.

export type CategoriaPrecio = {
  id: string; parent_id: string | null;
  grupo_aumento_id: string | null; grupo_aumento_usd_id: string | null;
};
export type ProductoPrecio = {
  categoria_id: string | null; moneda: string; grupo_aumento_id: string | null;
};

export const r2 = (n: number) => Math.round(n * 100) / 100;

// Grupo de aumento de un producto: el propio, si lo tiene; si no, el de su categoría o el de la
// categoría madre más cercana (en pesos o en dólares según la moneda del producto).
export function grupoEfectivo(p: ProductoPrecio, porId: Map<string, CategoriaPrecio>): string | null {
  if (p.grupo_aumento_id) return p.grupo_aumento_id;
  const usd = String(p.moneda) === 'USD';
  let c = p.categoria_id ? porId.get(p.categoria_id) : undefined;
  for (let i = 0; c && i < 20; i++) {
    const g = usd ? c.grupo_aumento_usd_id : c.grupo_aumento_id;
    if (g) return g;
    c = c.parent_id ? porId.get(c.parent_id) : undefined;
  }
  return null;
}

// Supabase corta en 1000 filas por consulta
export async function traerTodos(admin: any, tabla: string, columnas: string, orden = 'id'): Promise<any[]> {
  const todos: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from(tabla).select(columnas).order(orden).range(from, from + 999);
    if (error) throw error;
    todos.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return todos;
}

export function parseFactor(s: string): number {
  return Number(String(s).trim().replace(',', '.'));
}
export const fmtFactor = (f: number) => String(Number(f)).replace('.', ',');
export const pctDeFactor = (f: number) => Math.round((Number(f) - 1) * 10000) / 100;
