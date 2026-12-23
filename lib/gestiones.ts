// Gestiones con clientes (visitas y contactos), seguimientos y rutas: valores compartidos entre pantallas y API.

export const TIPOS_GESTION = [
  { id: 'visita', nombre: 'Visita presencial' },
  { id: 'llamada', nombre: 'Llamada' },
  { id: 'whatsapp', nombre: 'WhatsApp' },
  { id: 'mail', nombre: 'Mail' },
  { id: 'otro', nombre: 'Otro' },
] as const;

// Resultados del SGC 360 (mismos textos, para que el historial se lea igual)
export const RESULTADOS = [
  'Pidió cotización', 'Pedido directo', 'Consulta sobre cotización enviada',
  'Recordatorio de envío de pedido de cotización', 'Visita informativa', 'Volver luego',
  'No se logró contacto', 'Sin interés', 'Reclamo',
] as const;

export const TIPOS_ACCION = [
  'Seguimiento', 'Generar cotización', 'Enviar información', 'Llamada', 'Pedido',
  'Completar solicitud devuelta', 'Revisar actualización de cliente',
] as const;

export const PRIORIDADES = ['alta', 'media', 'baja'] as const;

export const nombreTipo = (id: string) => TIPOS_GESTION.find(t => t.id === id)?.nombre ?? id;

// Lunes de la semana de una fecha 'AAAA-MM-DD' (en UTC, sin corrimientos de zona horaria)
export function lunesDe(fecha: string): string {
  const d = new Date(fecha + 'T12:00:00Z');
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (dow - 1));
  return d.toISOString().slice(0, 10);
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(fecha + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export const fechaCorta = (f: string | null | undefined) =>
  f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '—';
