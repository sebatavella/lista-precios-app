import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esTecnico } from '@/lib/authz';

// CSV del registro (para la pestaña CONFIGURADOR de la planilla y como copia en el servidor propio)
export async function GET() {
  const actor = await getActor();
  if (!actor || !esTecnico(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const { data } = await admin.from('codificador_skus').select('sku, codigo, familia, nota, created_at').order('sku');
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '﻿sku,codigo_configurador,familia,nota,creado\n' +
    (data ?? []).map(r => [q(r.sku), q(r.codigo), q(r.familia), q(r.nota), q(r.created_at)].join(',')).join('\n');
  return new NextResponse(csv, { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="codificador-${new Date().toISOString().slice(0, 10)}.csv"`,
  } });
}
