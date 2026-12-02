import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';

// CSV con las combinaciones resueltas, para pegar en la pestaña CONFIGURADOR de la planilla
export async function GET() {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const { data } = await admin.from('solicitudes_configurador')
    .select('codigo, resuelta_at, productos(sku, nombre, moneda, precio_neto)')
    .eq('estado', 'resuelta').order('resuelta_at', { ascending: false });

  const vistos = new Set<string>();
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lineas = ['sku,codigo_configurador,nombre,moneda,precio_neto'];
  for (const r of (data ?? []) as any[]) {
    if (!r.productos || vistos.has(r.codigo)) continue;
    vistos.add(r.codigo);
    lineas.push([q(r.productos.sku), q(r.codigo), q(r.productos.nombre), q(r.productos.moneda), r.productos.precio_neto].join(','));
  }
  return new NextResponse('﻿' + lineas.join('\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="solicitudes-resueltas.csv"' },
  });
}
