import type { Aviso } from '@/lib/avisos-descuento';

const n = (x: number) => Number(Number(x).toFixed(2)).toString();

// Cajas amarillas: "Sumá 3 más de X y llevás 15% de descuento por cantidad (hoy 10%)"
export default function AvisosDescuento({ lista, className = '' }: { lista?: Aviso[]; className?: string }) {
  if (!lista || lista.length === 0) return null;
  return (
    <div className={`space-y-1 ${className}`}>
      {lista.map((s, i) => (
        <div key={i} className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded px-2 py-1.5">
          Sumá <b>{n(s.faltan)}</b> más de <b>{s.grupo}</b> y llevás <b>{n(s.dto_siguiente)}% de descuento</b> por cantidad
          {s.dto_actual > 0 ? ` (hoy ${n(s.dto_actual)}%)` : ''}.
        </div>
      ))}
    </div>
  );
}
