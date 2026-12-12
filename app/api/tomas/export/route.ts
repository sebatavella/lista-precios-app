import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

// Descarga todo el catálogo de tomas de fuerza en Excel (mismas columnas que acepta la importación)
export async function GET() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { data, error } = await createAdminClient().from('tomas_fuerza').select('*').order('orden').limit(10000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const filas = (data ?? []).map(r => ({
    veh_marca: r.veh_marca ?? '', veh_modelo: r.veh_modelo ?? '', caja_marca: r.caja_marca ?? '', caja_modelo: r.caja_modelo ?? '',
    toma_linea: r.toma_linea ?? '', toma_aplic: r.toma_aplic ?? '', cod_nir: r.cod_nir ?? '', cod_alternativa: r.cod_alternativa ?? '',
    cod_hydrom: r.sku ?? '', cod_m: r.cod_m ?? '', observaciones: r.observaciones ?? '',
  }));
  const ws = XLSX.utils.json_to_sheet(filas);
  ws['!cols'] = [14, 16, 14, 16, 10, 10, 20, 14, 16, 12, 40].map(wch => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'tomas_de_fuerza');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const fecha = new Date().toISOString().slice(0, 10);
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="tomas_de_fuerza_${fecha}.xlsx"`,
    },
  });
}
