import { NextResponse } from 'next/server';
import { getActor, esStaff, distribuidorEfectivoId } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

// Asigna (o quita) el vendedor de un cliente.
// - admin/supervisor: cualquier cliente y vendedor
// - distribuidor: solo sus clientes, y solo con vendedores propios
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { cliente_id, vendedor_id } = await req.json();
  if (!cliente_id || typeof cliente_id !== 'string')
    return NextResponse.json({ error: 'Falta el cliente' }, { status: 400 });
  const vendedorId: string | null = vendedor_id || null;

  const admin = createAdminClient();
  const { data: cliente } = await admin
    .from('clientes').select('id, distribuidor_id').eq('id', cliente_id).single();
  if (!cliente) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

  const miId = (await distribuidorEfectivoId(actor)) ?? '';

  if (!esStaff(actor)) {
    if (!miId || cliente.distribuidor_id !== miId)
      return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

    if (vendedorId) {
      const { data: v } = await admin
        .from('vendedores').select('id').eq('id', vendedorId).eq('distribuidor_id', miId).maybeSingle();
      if (!v) return NextResponse.json({ error: 'Ese vendedor no es tuyo' }, { status: 403 });
    }
  }

  const { error } = await admin.from('clientes').update({ vendedor_id: vendedorId }).eq('id', cliente_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
