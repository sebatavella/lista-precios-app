import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getActor, esAdmin } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import * as XLSX from 'xlsx';

export async function GET() {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  // Supabase devuelve como máximo 1000 filas por consulta: se pagina para exportar todo.
  const productos: any[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await admin
      .from('productos')
      .select(`
        sku, nombre, descripcion, tipo, origen, moneda, precio_neto, iva_pct, imagen_url, imagen_generica,
        categorias!inner(nombre)
      `)
      .eq('activo', true)
      .order('sku')
      .range(desde, desde + 999);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    productos.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  const filas = productos.map((p: any) => ({
    sku: p.sku,
    nombre: p.nombre,
    descripcion: p.descripcion || '',
    categoria: p.categorias?.nombre || '',
    tipo: p.tipo || '',
    origen: p.origen || 'Indistinto',
    moneda: p.moneda,
    precio_neto: p.precio_neto === null ? '' : p.precio_neto,
    iva_pct: p.iva_pct,
    imagen_url: p.imagen_url || '',
    imagen_generica: p.imagen_generica ? 'si' : ''
  }));

  const ws = XLSX.utils.json_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');
  
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="productos_hydrom_${new Date().toISOString().slice(0,10)}.xlsx"`
    }
  });
}