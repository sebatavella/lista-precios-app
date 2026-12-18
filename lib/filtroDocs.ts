// Filtros de listados de pedidos y cotizaciones (se aplican sobre las filas ya traídas)
export type FiltrosDocs = { q?: string; estado?: string; desde?: string; hasta?: string; vendedor?: string };

export const ESTADOS_DOCS: [string, string][] = [
  ['', 'Todos'],
  ['borrador', 'Borrador'],
  ['confirmada', 'Confirmada'],
  ['cumplido', 'Cumplido'],
  ['caducado', 'Caducado'],
  ['pendiente', 'Pendiente'],
  ['confirmado_vendedor', 'A cargar'],
  ['cargado', 'Cargado'],
  ['confirmado', 'Confirmado'],
  ['rechazado', 'Rechazado'],
];

export function etiquetaEstado(estado: string): string {
  return estado === 'confirmado_vendedor' ? 'a cargar' : estado;
}

// Nombre con el que se muestra al cliente del documento (eventual, nombre o email)
export function nombreDoc(p: any): string {
  if (p.es_eventual) return p.cliente_eventual_nombre ?? '';
  const c = Array.isArray(p.clientes) ? p.clientes[0] : p.clientes;
  const pr = Array.isArray(c?.profiles) ? c.profiles[0] : c?.profiles;
  return pr?.nombre || c?.email || '';
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filtrarDocs<T extends Record<string, any>>(lista: T[], f: FiltrosDocs): T[] {
  const q = sinAcentos((f.q ?? '').trim().replace(/^#/, ''));
  return lista.filter(p => {
    if (f.estado && p.estado !== f.estado) return false;
    if (f.vendedor === 'ninguno' ? !!p.vendedor_id : (f.vendedor && p.vendedor_id !== f.vendedor)) return false;
    const dia = String(p.created_at ?? '').slice(0, 10);
    if (f.desde && dia < f.desde) return false;
    if (f.hasta && dia > f.hasta) return false;
    if (q) {
      const c = Array.isArray(p.clientes) ? p.clientes[0] : p.clientes;
      const texto = sinAcentos([nombreDoc(p), c?.email ?? '', p.cliente_eventual_contacto ?? '', p.numero_sistema ?? ''].join(' '));
      if (String(p.numero) !== q && !texto.includes(q)) return false;
    }
    return true;
  });
}
