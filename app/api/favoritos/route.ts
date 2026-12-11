import { NextResponse } from 'next/server';
import { getActor } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ ids: [] });
  const { data } = await createAdminClient().from('favoritos').select('producto_id').eq('usuario_id', actor.user.id);
  return NextResponse.json({ ids: (data ?? []).map(f => f.producto_id) });
}

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const { producto_id, favorito } = await req.json().catch(() => ({}));
  if (!producto_id || typeof producto_id !== 'string') return NextResponse.json({ error: 'Falta el producto' }, { status: 400 });
  const admin = createAdminClient();
  const { error } = favorito
    ? await admin.from('favoritos').upsert({ usuario_id: actor.user.id, producto_id })
    : await admin.from('favoritos').delete().eq('usuario_id', actor.user.id).eq('producto_id', producto_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
