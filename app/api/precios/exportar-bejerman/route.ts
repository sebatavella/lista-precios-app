import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';
import { traerTodos } from '@/lib/precios';
import * as XLSX from 'xlsx';

// Archivo para importar en Bejerman: ?moneda=ARS (pesos) o ?moneda=USD (dólares)
// Columnas: Código ("       0.000.001.001"), Precio, Column 3 (código sin puntos; en dólares con ",0000")
export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const params = new URL(req.url).searchParams;
  const usd = params.get('moneda') === 'USD';
  const csv = params.get('formato') === 'csv';
  const admin = createAdminClient();
  const prods = await traerTodos(admin, 'productos', 'sku, moneda, precio_neto, activo', 'sku');

  const filas: (string | number)[][] = [['Código', 'Precio', 'Column 3']];
  let omitidos = 0;
  for (const p of prods) {
    if (!p.activo || p.precio_neto === null || (String(p.moneda) === 'USD') !== usd) continue;
    const sku = String(p.sku).trim();
    if (!/^[\d.]+$/.test(sku)) { omitidos++; continue; }
    const digitos = sku.replace(/\./g, '').padStart(10, '0');
    if (digitos.length > 10) { omitidos++; continue; }
    const codigo = `       ${digitos[0]}.${digitos.slice(1, 4)}.${digitos.slice(4, 7)}.${digitos.slice(7)}`;
    const corto = String(Number(digitos));
    filas.push([codigo, Number(p.precio_neto), usd ? `${corto},0000` : Number(corto)]);
  }

  if (csv) {
    // CSV con BOM, campos entre comillas (el código conserva los espacios) y punto decimal
    const lineas = filas.map((f, i) => i === 0 ? f.map(x => `"${x}"`).join(',') : `"${f[0]}",${f[1]},"${f[2]}"`);
    return new NextResponse('\uFEFF' + lineas.join('\r\n') + '\r\n', {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="bejerman_${usd ? 'dolares' : 'pesos'}_${new Date().toISOString().slice(0, 10)}.csv"`,
        'X-Omitidos': String(omitidos),
      },
    });
  }

  const ws = XLSX.utils.aoa_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, usd ? 'Para base datos dolares' : 'Para base datos pesos');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="bejerman_${usd ? 'dolares' : 'pesos'}_${new Date().toISOString().slice(0, 10)}.xlsx"`,
      'X-Omitidos': String(omitidos),
    },
  });
}
