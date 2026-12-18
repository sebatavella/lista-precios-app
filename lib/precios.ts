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
