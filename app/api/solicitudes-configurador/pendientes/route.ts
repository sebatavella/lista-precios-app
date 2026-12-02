import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';

export async function GET() {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const { data } = await admin.from('solicitudes_configurador').select('configurador, codigo').eq('estado', 'pendiente');
  const distintas = new Set((data ?? []).map(r => `${r.configurador}|${r.codigo}`));
  return NextResponse.json({ pendientes: distintas.size });
}
