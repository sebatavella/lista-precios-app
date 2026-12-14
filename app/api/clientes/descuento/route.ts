import { NextResponse } from 'next/server';
import { getActor, distribuidorEfectivoId } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

// El distribuidor (o su administrador adicional) cambia el descuento de uno de sus clientes.
// Solo toca el primer descuento y nunca puede superar el descuento total del propio distribuidor.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const distId = await distribuidorEfectivoId(actor);
  if (!distId) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const id = String(body?.id ?? '');
  const nuevo = Number(body?.descuento_pct);
  if (!id || !Number.isFinite(nuevo) || nuevo < 0 || nuevo > 100)
    return NextResponse.json({ error: 'El descuento tiene que estar entre 0 y 100.' }, { status: 400 });

  const admin = createAdminClient();
  const [{ data: cli }, { data: dist }] = await Promise.all([
    admin.from('clientes').select('id, distribuidor_id, descuento2_pct, descuento3_pct').eq('id', id).maybeSingle(),
    admin.from('clientes').select('descuento_total_pct, descuento_pct').eq('id', distId).maybeSingle(),
  ]);
  if (!cli || cli.distribuidor_id !== distId) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

  const tope = Number(dist?.descuento_total_pct ?? dist?.descuento_pct ?? 0);
  const total = 100 * (1 - (1 - nuevo / 100) * (1 - Number(cli.descuento2_pct ?? 0) / 100) * (1 - Number(cli.descuento3_pct ?? 0) / 100));
  if (total > tope + 0.0001)
    return NextResponse.json({ error: `El descuento no puede superar el tuyo (${Number(tope.toFixed(2))}%).` }, { status: 400 });

  const { error } = await admin.from('clientes').update({ descuento_pct: nuevo }).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
