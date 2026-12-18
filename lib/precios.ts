// Cálculo de precios: aumentos por categoría y (más adelante) precio por costo.

export type CategoriaBase = { id: string; nombre: string; parent_id: string | null };

export const r2 = (n: number) => Math.round(n * 100) / 100;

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

// Las categorías elegidas más todas sus subcategorías
export function conDescendientes(cats: CategoriaBase[], ids: string[]): Set<string> {
  const hijos = new Map<string, string[]>();
  for (const c of cats) if (c.parent_id) hijos.set(c.parent_id, [...(hijos.get(c.parent_id) ?? []), c.id]);
  const out = new Set<string>();
  const cola = [...ids];
  while (cola.length) {
    const id = cola.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    cola.push(...(hijos.get(id) ?? []));
  }
  return out;
}

// "Raíz / Subcategoría" para cada categoría
export function etiquetasCategorias(cats: CategoriaBase[]): Map<string, string> {
  const porId = new Map(cats.map(c => [c.id, c]));
  const m = new Map<string, string>();
  for (const c of cats) {
    const partes: string[] = [];
    let x: CategoriaBase | undefined = c;
    for (let i = 0; x && i < 20; i++) { partes.unshift(x.nombre.trim()); x = x.parent_id ? porId.get(x.parent_id) : undefined; }
    m.set(c.id, partes.join(' / '));
  }
  return m;
}

// Códigos pegados en un cuadro de texto (separados por espacios, comas o renglones)
export function parseCodigos(txt: string): string[] {
  return [...new Set(String(txt ?? '').split(/[\s,;]+/).map(s => s.trim()).filter(Boolean))];
}

export function parseFactor(s: string): number {
  return Number(String(s).trim().replace(',', '.'));
}
export const fmtFactor = (f: number) => String(Number(f)).replace('.', ',');
export const pctDeFactor = (f: number) => Math.round((Number(f) - 1) * 10000) / 100;

// ---------- Precio a partir del costo ----------
// lista = costo × margen ÷ (0,65 × 0,9 × 0,82) ÷ (1 − descuento máximo por cantidad)
export const CADENA_DEFAULT = [0.65, 0.9, 0.82];

export function parseNumeroAR(v: any): number {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/[$\sA-Za-z]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Number(s);
}

export function calcularLista(costo: number, margen: number, cadena: number[], dtoMaxPct: number): number {
  const divisor = cadena.reduce((a, f) => a * f, 1) * (1 - dtoMaxPct / 100);
  return r2((costo * margen) / divisor);
}

// Margen de la categoría más cercana (la propia o una ancestra) que lo tenga cargado
export function margenDeCategoria(cats: (CategoriaBase & { margen?: number | null })[], id: string | null): number | null {
  const porId = new Map(cats.map(c => [c.id, c]));
  let x = id ? porId.get(id) : undefined;
  for (let i = 0; x && i < 20; i++) {
    if (x.margen !== null && x.margen !== undefined) return Number(x.margen);
    x = x.parent_id ? porId.get(x.parent_id) : undefined;
  }
  return null;
}

// Descuento máximo por cantidad (mayor escalón) de los grupos que contienen la categoría del producto
export function descuentosMaximos(
  cats: CategoriaBase[],
  grupos: { id: string }[],
  grupoCats: { grupo_id: string; categoria_id: string }[],
  reglas: { grupo_id: string; origen: string; descuento_pct: number }[],
  prods: { id: string; categoria_id: string | null; moneda: any }[],
): Map<string, number> {
  const porCat = new Map<string, { grupo: string }[]>();
  for (const g of grupos) {
    const ids = grupoCats.filter(x => x.grupo_id === g.id).map(x => x.categoria_id);
    for (const cid of conDescendientes(cats, ids)) porCat.set(cid, [...(porCat.get(cid) ?? []), { grupo: g.id }]);
  }
  const out = new Map<string, number>();
  for (const p of prods) {
    if (!p.categoria_id) { out.set(p.id, 0); continue; }
    const origen = String(p.moneda) === 'USD' ? 'Importado' : 'Nacional';
    let max = 0;
    for (const { grupo } of porCat.get(p.categoria_id) ?? [])
      for (const r of reglas)
        if (r.grupo_id === grupo && (r.origen === origen || r.origen === 'Indistinto')) max = Math.max(max, Number(r.descuento_pct));
    out.set(p.id, max);
  }
  return out;
}
