import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { puedeVerVendedor } from '@/lib/cartera';

const reFecha = /^\d{4}-\d{2}-\d{2}$/;

// Cronograma de rutas de un vendedor de Hydrom y las zonas de su cartera. ?vendedor_id=&desde=&hasta=
export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const url = new URL(req.url);
  const vendedorId = url.searchParams.get('vendedor_id') ?? '';
  if (!vendedorId || !(await puedeVerVendedor(actor, vendedorId)))
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  let q = admin.from('rutas').select('id, semana_desde, zonas, observaciones').eq('vendedor_id', vendedorId).order('semana_desde');
  const desde = url.searchParams.get('desde'), hasta = url.searchParams.get('hasta');
  if (desde && reFecha.test(desde)) q = q.gte('semana_desde', desde);
  if (hasta && reFecha.test(hasta)) q = q.lte('semana_desde', hasta);
  const [{ data: rutas }, { data: cs }] = await Promise.all([
    q, admin.from('cuentas').select('zona').eq('vendedor_id', vendedorId).eq('activo', true),
  ]);
  // Zonas de la cartera del vendedor con cuántos clientes tiene cada una
  const zonas: Record<string, number> = {};
  for (const c of cs ?? []) if (c.zona) zonas[c.zona] = (zonas[c.zona] ?? 0) + 1;
  return NextResponse.json({
    rutas: rutas ?? [],
    zonas: Object.entries(zonas).map(([zona, clientes]) => ({ zona, clientes }))
      .sort((a, b) => a.zona.localeCompare(b.zona, 'es', { numeric: true })),
  });
}

// Define (o borra, con zonas vacías) la ruta de una semana. Solo admin y supervisor.
// body: { vendedor_id, semana_desde (lunes), zonas: string[], observaciones? }
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const b = await req.json();
  const semana = String(b.semana_desde ?? '');
  if (!reFecha.test(semana) || new Date(semana + 'T12:00:00Z').getUTCDay() !== 1)
    return NextResponse.json({ error: 'La semana tiene que empezar un lunes' }, { status: 400 });
  const admin = createAdminClient();
  const { data: v } = await admin.from('vendedores').select('id').eq('id', b.vendedor_id).is('distribuidor_id', null).maybeSingle();
  if (!v) return NextResponse.json({ error: 'Vendedor inválido' }, { status: 400 });
  const zonas = Array.isArray(b.zonas) ? Array.from(new Set(b.zonas.map((z: any) => String(z).trim()).filter(Boolean))).slice(0, 20) : [];

  if (zonas.length === 0) {
    const { error } = await admin.from('rutas').delete().eq('vendedor_id', v.id).eq('semana_desde', semana);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, borrada: true });
  }
  const { error } = await admin.from('rutas').upsert({
    vendedor_id: v.id, semana_desde: semana, zonas,
    observaciones: String(b.observaciones ?? '').trim().slice(0, 1000) || null,
    creado_por: actor.user.id, updated_at: new Date().toISOString(),
  }, { onConflict: 'vendedor_id,semana_desde' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
