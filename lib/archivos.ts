// Validación de imágenes subidas: solo formatos seguros (sin SVG, que puede llevar scripts),
// con tamaño máximo, y la extensión se deduce del tipo real, no del nombre que manda el usuario.
const TIPOS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function validarImagen(
  file: File | null, maxMB = 5
): { ok: true; ext: string; tipo: string } | { ok: false; error: string } {
  if (!file || typeof file === 'string') return { ok: false, error: 'No se recibió ningún archivo' };
  const ext = TIPOS[file.type];
  if (!ext) return { ok: false, error: 'Formato no permitido. Usá PNG, JPG, WEBP o GIF.' };
  if (file.size > maxMB * 1024 * 1024) return { ok: false, error: `La imagen supera los ${maxMB} MB.` };
  return { ok: true, ext, tipo: file.type };
}


// Saca el SKU del nombre del archivo. Acepta "7.202.512.022.jpg" y también
// "7.202.512.022 BG1A D 22 EF8FL.jpg" (SKU seguido de la descripción): el SKU es
// el primer "bloque con puntos" del nombre. Los patrones de familia ("7.202.xxx.xxx") también sirven.
export function skuDesdeNombreArchivo(nombre: string): string {
  const sinExt = nombre.replace(/\.(jpe?g|png|webp|gif)$/i, '').trim();
  const m = sinExt.match(/^[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)+/);
  const sku = (m ? m[0] : sinExt.split(/\s+/)[0]).replace(/\.+$/, '');
  return sku.trim();
}
