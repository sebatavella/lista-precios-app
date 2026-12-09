import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Parte "A/B/C" en niveles, pero NO corta las barras que están dentro de paréntesis:
 * "Grupo 1 Serie A/Especiales (Ford/New Holland)" -> ["Grupo 1 Serie A", "Especiales (Ford/New Holland)"]
 */
export function partirRuta(path: string): string[] {
  const partes: string[] = [];
  let actual = '';
  let prof = 0;
  for (const ch of path) {
    if (ch === '(') prof++;
    else if (ch === ')') prof = Math.max(0, prof - 1);
    if (ch === '/' && prof === 0) { partes.push(actual); actual = ''; }
    else actual += ch;
  }
  partes.push(actual);
  return partes.map(p => p.trim()).filter(Boolean);
}

/**
 * Recibe "Sección/Subsección" y devuelve el UUID de la subsección,
 * creando los niveles que falten en la tabla `categorias`.
 */
export async function resolverCategoriaJerarquica(
  admin: SupabaseClient,
  path: string | null | undefined
): Promise<string | null> {
  if (!path) return null;
  const partes = partirRuta(path);
  let parent_id: string | null = null;
  for (let i = 0; i < partes.length; i++) {
    const nombre = partes[i];
    let q = admin.from('categorias').select('id').eq('nombre', nombre);
    if (parent_id) q = q.eq('parent_id', parent_id);
    else q = q.is('parent_id', null);
    const { data: existente } = await q.maybeSingle();
    if (existente) {
      parent_id = existente.id;
    } else {
      const insertRes: { data: { id: string } | null; error: unknown } = await admin
        .from('categorias')
        .insert({ nombre, parent_id, orden: 0 })
        .select('id')
        .single();
      if (insertRes.error) throw insertRes.error;
      parent_id = insertRes.data!.id;
    }
  }
  return parent_id;
}