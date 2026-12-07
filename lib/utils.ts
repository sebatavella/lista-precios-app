import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(n: number, moneda: 'ARS' | 'USD') {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: moneda, minimumFractionDigits: 2
  }).format(n);
}

export function formatPct(n: number) {
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}%`;
}
export function calcularSiguienteVersion(actual: string): string {
  if (!actual) return '1';
  
  // Quitamos cualquier letra al final (ej: "118b" -> "118")
  const match = actual.match(/^(\d+)/);
  if (!match) return '1';
  
  const numero = parseInt(match[1], 10);
  return (numero + 1).toString();
}

// Productos que se venden por metro (mangueras, caños, tubos, barras, cobertores)
export function esPorMetro(p: { sku?: string | null; nombre?: string | null }): boolean {
  const sku = p.sku ?? '';
  if (/^(5\.(031|075|095|185|275)\.|8\.(10\d|11\d|12\d|190|191|207)\.)/.test(sku)) return true;
  return /^(manguera|barra|tubo|ca[ñn]o|cobertor)/i.test((p.nombre ?? '').trim());
}

export function etiquetaPrecioLista(p: { sku?: string | null; nombre?: string | null }): string {
  return esPorMetro(p) ? 'Precio de lista por metro' : 'Precio de lista unitario';
}
