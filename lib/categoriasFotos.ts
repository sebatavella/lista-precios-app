// Ayudas para subir fotos de categorías por nombre de archivo.
export function normalizarNombre(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function nombreSinExtension(archivo: string): string {
  return archivo.replace(/\.(jpe?g|png|webp|gif)$/i, '').trim();
}

export type CatBasica = { id: string; nombre: string; parent_id: string | null; imagen_url?: string | null; orden?: number | null };

// Para cada categoría: el nombre de archivo que hay que usar. Si el nombre se repite en el árbol
// ("Repuestos", "Kits de reparación"...), se antepone el de la categoría madre: "Grupo 1 Serie A - Repuestos".
export function nombresDeArchivo(cats: CatBasica[]) {
  const porId = new Map(cats.map(c => [c.id, c]));
  const cuenta = new Map<string, number>();
  for (const c of cats) { const k = normalizarNombre(c.nombre); cuenta.set(k, (cuenta.get(k) ?? 0) + 1); }
  return cats.map(c => {
    const padre = c.parent_id ? porId.get(c.parent_id) : null;
    const repetido = (cuenta.get(normalizarNombre(c.nombre)) ?? 0) > 1;
    const archivo = repetido && padre ? `${padre.nombre} - ${c.nombre}` : c.nombre;
    return { ...c, archivo: archivo.replace(/[\\/:*?"<>|]+/g, '-') };
  });
}

// Busca la categoría que corresponde a un nombre de archivo (sin extensión).
export function buscarCategoria(cats: CatBasica[], nombreArchivo: string):
  { ok: true; cat: CatBasica } | { ok: false; error: string } {
  const f = normalizarNombre(nombreSinExtension(nombreArchivo));
  if (!f) return { ok: false, error: 'El archivo no tiene nombre' };
  const porId = new Map(cats.map(c => [c.id, c]));

  const conPadre = cats.filter(c => {
    const p = c.parent_id ? porId.get(c.parent_id) : null;
    return p && normalizarNombre(`${p.nombre} ${c.nombre}`) === f;
  });
  if (conPadre.length === 1) return { ok: true, cat: conPadre[0] };

  const simples = cats.filter(c => normalizarNombre(c.nombre) === f);
  if (simples.length === 1) return { ok: true, cat: simples[0] };
  if (simples.length === 0) return { ok: false, error: `No hay ninguna categoría llamada "${nombreSinExtension(nombreArchivo)}"` };

  const opciones = simples.map(c => {
    const p = c.parent_id ? porId.get(c.parent_id) : null;
    return p ? `"${p.nombre} - ${c.nombre}"` : `"${c.nombre}"`;
  });
  return { ok: false, error: `Hay ${simples.length} categorías con ese nombre. Usá: ${opciones.join(' o ')}` };
}
