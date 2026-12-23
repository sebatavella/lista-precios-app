import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { cuentaVisible, vendedorDelActor, puedeVerVendedor } from '@/lib/cartera';
import { PRIORIDADES, TIPOS_ACCION } from '@/lib/gestiones';

const reFecha = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: any, n: number) => String(v ?? '').trim().slice(0, n) || null;

// Alta de un seguimiento manual sobre una ficha de la cartera.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const b = await req.json();
  const cuenta = await cuentaVisible(actor, b.cuenta_id);
  if (!cuenta) return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });

  const titulo = texto(b.titulo, 160);
  if (!titulo) return NextResponse.json({ error: 'Falta qué hay que hacer' }, { status: 400 });
  // El staff puede asignarlo a otro vendedor de Hydrom; el vendedor, a sí mismo
  let vendedorId = (await vendedorDelActor(actor)) ?? cuenta.vendedor_id;
  if (esStaff(actor) && b.vendedor_id) vendedorId = String(b.vendedor_id);

  const admin = createAdminClient();
  const { data, error } = await admin.from('acciones').insert({
    cuenta_id: cuenta.id, vendedor_id: vendedorId, origen: 'manual',
    tipo: (TIPOS_ACCION as readonly string[]).includes(b.tipo) ? b.tipo : 'Seguimiento',
    titulo, detalle: texto(b.detalle, 4000),
    fecha_objetivo: reFecha.test(String(b.fecha_objetivo ?? '')) ? b.fecha_objetivo : null,
    prioridad: (PRIORIDADES as readonly string[]).includes(b.prioridad) ? b.prioridad : 'media',
    creado_por: actor.user.id,
  }).select('id').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}

// Cerrar, cancelar, reabrir o reprogramar un seguimiento. body: { id, estado?, fecha_objetivo?, nota? }
export async function PATCH(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const b = await req.json();
  const admin = createAdminClient();
  const { data: acc } = await admin.from('acciones').select('id, cuenta_id, vendedor_id').eq('id', b.id).maybeSingle();
  if (!acc) return NextResponse.json({ error: 'Seguimiento no encontrado' }, { status: 404 });
  const permitido = esStaff(actor)
    || (!!acc.vendedor_id && await puedeVerVendedor(actor, acc.vendedor_id))
    || (!!acc.cuenta_id && !!(await cuentaVisible(actor, acc.cuenta_id)));
  if (!permitido) return NextResponse.json({ error: 'Seguimiento no encontrado' }, { status: 404 });

  const cambios: Record<string, any> = {};
  if (b.estado) {
    if (!['pendiente', 'cerrada', 'cancelada'].includes(b.estado)) return NextResponse.json({ error: 'Estado inválido' }, { status: 400 });
    cambios.estado = b.estado;
    const cierra = b.estado !== 'pendiente';
    cambios.cerrada_at = cierra ? new Date().toISOString() : null;
    cambios.cerrada_por = cierra ? actor.user.id : null;
    cambios.nota_cierre = cierra ? texto(b.nota, 2000) : null;
  }
  if (b.fecha_objetivo !== undefined) {
    if (b.fecha_objetivo !== null && !reFecha.test(String(b.fecha_objetivo))) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
    cambios.fecha_objetivo = b.fecha_objetivo;
  }
  if (Object.keys(cambios).length === 0) return NextResponse.json({ error: 'Nada para cambiar' }, { status: 400 });
  const { error } = await admin.from('acciones').update(cambios).eq('id', acc.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
