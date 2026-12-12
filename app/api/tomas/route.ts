import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { limpiarToma } from '@/lib/tomasConfig';

async function staff() {
  const actor = await getActor();
  return actor && esStaff(actor) ? actor : null;
}

// Lista completa para el administrador, marcando si el código Hydrom existe como producto activo
export async function GET() {
  if (!(await staff())) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const { data, error } = await admin.from('tomas_fuerza').select('*').order('orden').order('veh_marca').limit(10000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const skus = Array.from(new Set((data ?? []).map(r => r.sku).filter(Boolean)));
  const { data: prods } = skus.length ? await admin.from('productos').select('sku').eq('activo', true).in('sku', skus) : { data: [] as any[] };
  const ok = new Set((prods ?? []).map(p => p.sku));
  return NextResponse.json({ registros: (data ?? []).map(r => ({ ...r, sku_ok: r.sku ? ok.has(r.sku) : null })) });
}

export async function POST(req: Request) {
  if (!(await staff())) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const v = limpiarToma(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const admin = createAdminClient();
  const { data: ult } = await admin.from('tomas_fuerza').select('orden').order('orden', { ascending: false }).limit(1);
  const { data, error } = await admin.from('tomas_fuerza').insert({ ...v.data, orden: (ult?.[0]?.orden ?? 0) + 1 }).select('id').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}

export async function PUT(req: Request) {
  if (!(await staff())) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!body?.id) return NextResponse.json({ error: 'Falta el registro' }, { status: 400 });
  const v = limpiarToma(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { error } = await createAdminClient().from('tomas_fuerza').update(v.data).eq('id', body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await staff())) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { id } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: 'Falta el registro' }, { status: 400 });
  const { error } = await createAdminClient().from('tomas_fuerza').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
