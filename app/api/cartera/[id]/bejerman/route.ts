import { NextResponse } from 'next/server';
import { getActor } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { vendedoresDeCartera } from '@/lib/cartera';

// Datos de Bejerman (Hydrom + Prueba) de una ficha de la cartera: clientes asociados con lo facturado,
// notas de pedido (pendientes y del último año) y últimos comprobantes. Lo carga lista_bejerman.py cada hora.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const alcance = await vendedoresDeCartera(actor);
  if (alcance !== null && alcance.length === 0) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const admin = createAdminClient();
  const { data: cuenta } = await admin.from('cuentas').select('id, vendedor_id').eq('id', id).maybeSingle();
  if (!cuenta || (alcance !== null && !(cuenta.vendedor_id && alcance.includes(cuenta.vendedor_id))))
    return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });

  const [{ data: clientes }, { data: np }, { data: facturas }, { data: sync }] = await Promise.all([
    admin.from('bej_clientes').select('*').eq('cuenta_id', id).order('neto_12m', { ascending: false }),
    admin.from('bej_np').select('base, np, reng, femision, fentrega, codigo, descr, um, cantidad, pendiente, importe, importe_pend, usd, vendedor')
      .eq('cuenta_id', id).order('femision', { ascending: false }).order('np', { ascending: false }).order('reng').limit(300),
    admin.from('bej_facturas').select('base, tipo, nro, fecha, neto').eq('cuenta_id', id).order('fecha', { ascending: false }).limit(30),
    admin.from('bej_sync').select('generado').eq('id', 1).maybeSingle(),
  ]);
  return NextResponse.json({ clientes: clientes ?? [], np: np ?? [], facturas: facturas ?? [], actualizado: sync?.generado ?? null });
}
