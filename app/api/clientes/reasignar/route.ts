import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

// Pasa todos los clientes directos de Hydrom (sin distribuidor) de un vendedor a otro.
// Solo admin/supervisor. desde = id de vendedor o 'ninguno' (clientes sin vendedor); hacia = id o null (sin vendedor).
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  let body: any;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  const desde: string | undefined = body?.desde;
  const hacia: string | null = body?.hacia || null;
  if (!desde || typeof desde !== 'string')
    return NextResponse.json({ error: 'Falta el vendedor de origen' }, { status: 400 });
  if ((desde === 'ninguno' ? null : desde) === hacia)
    return NextResponse.json({ error: 'El origen y el destino son iguales' }, { status: 400 });

  const admin = createAdminClient();

  // El destino tiene que ser un vendedor de Hydrom activo
  if (hacia) {
    const { data: v } = await admin
      .from('vendedores').select('id').eq('id', hacia).eq('activo', true).is('distribuidor_id', null).maybeSingle();
    if (!v) return NextResponse.json({ error: 'El vendedor de destino no es válido' }, { status: 400 });
  }

  let q = admin.from('clientes').update({ vendedor_id: hacia }).is('distribuidor_id', null);
  q = desde === 'ninguno' ? q.is('vendedor_id', null) : q.eq('vendedor_id', desde);
  const { data, error } = await q.select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, actualizados: data?.length ?? 0 });
}
