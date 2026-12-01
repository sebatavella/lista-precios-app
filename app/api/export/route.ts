import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import * as XLSX from 'xlsx';

export async function GET() {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const { data: productos } = await admin
    .from('productos')
    .select(`
      sku, nombre, descripcion, tipo, origen, moneda, precio_neto, iva_pct, imagen_url,
      categorias!inner(nombre)
    `)
    .eq('activo', true)
    .order('sku');

  const filas = (productos ?? []).map((p: any) => ({
    sku: p.sku,
    nombre: p.nombre,
    descripcion: p.descripcion || '',
    categoria: p.categorias?.nombre || '',
    tipo: p.tipo || '',
    origen: p.origen || 'Indistinto',
    moneda: p.moneda,
    precio_neto: p.precio_neto === null ? '' : p.precio_neto,
    iva_pct: p.iva_pct,
    imagen_url: p.imagen_url || ''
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