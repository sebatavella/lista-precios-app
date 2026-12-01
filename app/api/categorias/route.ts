import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getActor, esStaff } from '@/lib/authz';

export async function POST(req: Request) {
  const supabase = await createClient();
  const actor = await getActor();
  if (!actor) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }
  if (!esStaff(actor)) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const body = await req.json();
  const { error } = await supabase.from('categorias').insert({
    nombre: body.nombre,
    parent_id: body.parent_id || null,
    orden: 0
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}