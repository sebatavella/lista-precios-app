import { fechaCorta } from '@/lib/gestiones';

const COLOR: Record<string, string> = {
  A: 'bg-emerald-600 text-white', B: 'bg-sky-600 text-white', C: 'bg-slate-300 text-slate-700',
};

// Categoría ABC del cliente (con * si la fijó el coordinador a mano)
export function BadgeCategoria({ salud }: { salud: any }) {
  if (!salud) return null;
  return (
    <span title={`Categoría ${salud.categoria}${salud.manual ? ' (fijada a mano)' : ' (por lo facturado en 12 meses)'} · contacto cada ${salud.frecuencia} días`}
      className={`inline-block text-[10px] font-bold w-5 text-center rounded ${COLOR[salud.categoria] ?? ''}`}>
      {salud.categoria}{salud.manual ? '*' : ''}
    </span>
  );
}

// Atraso de contacto y "se enfría", en chips chicos
export function ChipsSalud({ salud }: { salud: any }) {
  if (!salud) return null;
  return (
    <>
      {salud.atraso > 0 && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-100 text-orange-800"
          title={salud.ultimo_contacto ? `Último contacto ${fechaCorta(salud.ultimo_contacto)}; frecuencia ${salud.frecuencia} días` : 'Sin contactos registrados'}>
          {salud.ultimo_contacto ? `${salud.atraso} d atrasado` : 'nunca contactado'}
        </span>
      )}
      {salud.enfriando && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800"
          title={`Compraba cada ~${salud.enfriando.ritmo} días; última factura ${fechaCorta(salud.enfriando.ultima_compra)}`}>
          se enfría · {salud.enfriando.dias_sin_compra} d sin comprar
        </span>
      )}
    </>
  );
}
