import { NextResponse } from 'next/server';
import { getActor, clientesGestionados } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';

// Clientes a los que el usuario puede cotizar: todos (admin/supervisor),
// los de su red (distribuidor) o los que le corresponden (vendedor de un equipo).
export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const ids = await clientesGestionados(actor);
  if (ids !== null && ids.length === 0) return NextResponse.json({ clientes: [] });

  const admin = createAdminClient();
  let q = admin.from('clientes')
    .select('id, email, descuento_pct, descuento_total_pct, profiles(nombre)')
    .eq('activo', true);
  if (ids !== null) q = q.in('id', ids);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const clientes = (data ?? []).map((c: any) => ({
    id: c.id,
    email: c.email,
    descuento_pct: c.descuento_total_pct ?? c.descuento_pct,
    profiles: { nombre: (Array.isArray(c.profiles) ? c.profiles[0] : c.profiles)?.nombre ?? null },
  }));
  return NextResponse.json({ clientes });
}
