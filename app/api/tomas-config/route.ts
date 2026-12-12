import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { nirVisible } from '@/lib/tomasConfig';

export async function GET() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const [{ data: cfg }, { count }] = await Promise.all([
    admin.from('config').select('value').eq('key', 'tomas_mostrar_nir').maybeSingle(),
    admin.from('tomas_fuerza').select('id', { count: 'exact', head: true }),
  ]);
  return NextResponse.json({ mostrar_nir: nirVisible(cfg?.value), total: count ?? 0 });
}

export async function PUT(req: Request) {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { mostrar_nir } = await req.json().catch(() => ({}));
  if (typeof mostrar_nir !== 'boolean') return NextResponse.json({ error: 'Dato inválido' }, { status: 400 });
  const { error } = await createAdminClient().from('config').upsert({ key: 'tomas_mostrar_nir', value: mostrar_nir }, { onConflict: 'key' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
