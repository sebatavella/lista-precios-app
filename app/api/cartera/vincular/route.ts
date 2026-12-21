import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

// Vincula (o desvincula) un usuario de la lista con una ficha de la cartera. Admin y supervisor.
// body: { cliente_id, cuenta_id | null }
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const { cliente_id, cuenta_id } = await req.json();
  if (!cliente_id) return NextResponse.json({ error: 'Falta el usuario' }, { status: 400 });
  const admin = createAdminClient();

  const { data: cli } = await admin.from('clientes').select('id, profiles!inner(rol)').eq('id', cliente_id).maybeSingle();
  const rol = (Array.isArray((cli as any)?.profiles) ? (cli as any).profiles[0] : (cli as any)?.profiles)?.rol;
  if (!cli || !['cliente', 'distribuidor'].includes(rol))
    return NextResponse.json({ error: 'Solo se vinculan usuarios clientes o distribuidores' }, { status: 400 });

  if (cuenta_id) {
    const { data: c } = await admin.from('cuentas').select('id').eq('id', cuenta_id).maybeSingle();
    if (!c) return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });
  }
  const { error } = await admin.from('clientes').update({ cuenta_id: cuenta_id || null }).eq('id', cliente_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
