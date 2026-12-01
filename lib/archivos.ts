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
