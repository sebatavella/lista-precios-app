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