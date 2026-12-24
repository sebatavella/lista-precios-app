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

// Motivos al perder una cotización (para saber por qué se pierden ventas)
export const MOTIVOS_PERDIDA = [
  'Precio', 'Plazo de entrega', 'Eligió la competencia', 'Sin stock', 'Se postergó / sin necesidad', 'Sin respuesta del cliente', 'Otro',
] as const;

export const CARGOS_CONTACTO = ['Compras', 'Mantenimiento', 'Ingeniería', 'Producción', 'Dueño / Gerencia', 'Administración', 'Otro'] as const;

// Días hasta el seguimiento automático de una cotización enviada (SLA del SGC 360)
export const DIAS_SEGUIMIENTO_COTIZACION = 7;

// Indicadores de los vendedores (mejora de CRM 5). Metas iniciales: las del SGC 360 (PARAMETROS y tablero de Horacio).
// Se editan desde Admin -> Indicadores (config 'metas_crm').
export type Metas = {
  cobertura: number;        // clientes de la ruta visitados / clientes de la ruta
  gestiones_semana: number; // gestiones registradas por semana
  contacto: number;         // gestiones con contacto efectivo / gestiones
  interes: number;          // pidió cotización / contactos efectivos
  conversion: number;       // cotizaciones ganadas / cotizaciones con resultado
  seguimiento: number;      // seguimientos cerrados a tiempo / seguimientos que vencían en el período
};
export const METAS_INICIALES: Metas = {
  cobertura: 0.8, gestiones_semana: 15, contacto: 0.85, interes: 0.27, conversion: 0.2, seguimiento: 0.9,
};
