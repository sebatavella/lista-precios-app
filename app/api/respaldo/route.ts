import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Copia de seguridad de los datos de la app en un archivo JSON. Solo admin.
// No incluye contraseñas (viven en el sistema de acceso de Supabase) ni los archivos subidos.
const TABLAS = [
  'categorias', 'productos', 'reglas_descuento', 'profiles', 'clientes', 'cliente_reglas',
  'vendedores', 'pedidos', 'pedido_items', 'versiones_lista', 'novedades', 'config', 'catalogos_tecnicos',
  'solicitudes_configurador', 'codificador_skus', 'codificador_log',
];

export async function GET() {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const admin = createAdminClient();
  const salida: Record<string, any[] | { error: string }> = {};
  for (const t of TABLAS) {
    const filas: any[] = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await admin.from(t).select('*').range(desde, desde + 999);
      if (error) { salida[t] = { error: error.message }; break; }
      filas.push(...(data ?? []));
      if (!data || data.length < 1000) { salida[t] = filas; break; }
    }
  }

  const fecha = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify({ generado: new Date().toISOString(), tablas: salida }), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="respaldo-hydrom-${fecha}.json"`,
    },
  });
}
