import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { METAS_INICIALES, type Metas } from '@/lib/gestiones';
import { leerMetas } from '@/lib/metas';

export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  return NextResponse.json({ metas: await leerMetas() });
}

// Solo admin y supervisor. body: Partial<Metas> (proporciones entre 0 y 1; gestiones_semana en cantidad)
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const b = await req.json();
  const actual = await leerMetas();
  const nuevas: any = { ...actual };
  for (const k of Object.keys(METAS_INICIALES) as (keyof Metas)[]) {
    if (b[k] === undefined) continue;
    const n = Number(b[k]);
    const max = k === 'gestiones_semana' ? 500 : 1;
    if (!Number.isFinite(n) || n < 0 || n > max) return NextResponse.json({ error: `Meta inválida: ${k}` }, { status: 400 });
    nuevas[k] = n;
  }
  const { error } = await createAdminClient().from('config').upsert({ key: 'metas_crm', value: nuevas }, { onConflict: 'key' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, metas: nuevas });
}
