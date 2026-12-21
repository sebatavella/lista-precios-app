import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, puedeActuarSobreCliente } from '@/lib/authz';
import { cuentaParaActor } from '@/lib/cartera';

// Cálculo en vivo para el carrito. Según para quién se prepara el documento:
//  - sin cliente_id ni eventual_pct: con los descuentos del propio usuario (pedido a Hydrom)
//  - cliente_id: con los descuentos de ese cliente (solo si el usuario puede actuar sobre él)
//  - eventual_pct: cliente eventual (descuentos por cantidad del que cotiza, descuento base escrito a mano)
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { items, cliente_id, eventual_pct, eventual_hydrom, cuenta_id } = await req.json();
  if (!Array.isArray(items) || items.length === 0)
    return NextResponse.json({ error: 'Sin items' }, { status: 400 });

  let clienteCalc = actor.user.id;
  // Ficha de la cartera con usuario vinculado: con los descuentos de ese usuario
  if (cuenta_id) {
    const cs = await cuentaParaActor(actor, cuenta_id);
    if (!cs) return NextResponse.json({ error: 'Cliente de cartera no encontrado' }, { status: 404 });
    if (cs.clienteId) clienteCalc = cs.clienteId;
  } else if (cliente_id) {
    if (!(await puedeActuarSobreCliente(actor, cliente_id)))
      return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });
    clienteCalc = cliente_id;
  }

  let pctEventual: number | null = null;
  if (eventual_pct !== undefined && eventual_pct !== null) {
    const n = Number(eventual_pct);
    if (!Number.isFinite(n) || n < 0 || n > 100)
      return NextResponse.json({ error: 'Descuento inválido' }, { status: 400 });
    pctEventual = n;
  }

  const admin = createAdminClient();

  // Separar por moneda: el cliente puede tener ambos carritos.
  const { data: productos } = await admin
    .from('productos')
    .select('id, moneda')
    .in('id', items.map((i: any) => i.producto_id));

  const porMoneda: Record<'ARS' | 'USD', any[]> = { ARS: [], USD: [] };
  for (const it of items) {
    const p = productos?.find(x => x.id === it.producto_id);
    if (p) porMoneda[p.moneda as 'ARS' | 'USD'].push(it);
  }

  const r2 = (n: number) => Math.round(n * 100) / 100;
  const resultados: any = {};
  const sugerencias: any = {};
  for (const m of ['ARS', 'USD'] as const) {
    if (porMoneda[m].length === 0) continue;
    const { data, error } = await admin.rpc('calcular_pedido', {
      p_cliente_id: clienteCalc,
      p_items: porMoneda[m]
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    let c: any = data;

    // Eventual de Hydrom: sin descuentos por cantidad, a precio de lista
    if (pctEventual !== null && eventual_hydrom === true) {
      const its = c.items.map((i: any) => ({ ...i, descuento_cantidad_pct: 0, precio_neto_con_dto_cant: i.precio_neto_snapshot, subtotal_neto_linea: r2(i.precio_neto_snapshot * i.cantidad) }));
      c = { ...c, items: its, subtotal_neto_bruto: r2(its.reduce((a: number, i: any) => a + i.subtotal_neto_linea, 0)) };
    }

    // Cliente eventual: se reemplaza el descuento base por el escrito a mano (igual que al generar la cotización)
    if (pctEventual !== null) {
      const bruto = c.subtotal_neto_bruto;
      const montoDto = r2(bruto * pctEventual / 100);
      const final = r2(bruto - montoDto);
      const iva = r2(c.items.reduce(
        (acc: number, i: any) => acc + r2(i.subtotal_neto_linea * (1 - pctEventual! / 100) * (i.iva_pct_snapshot / 100)), 0));
      c = { ...c, descuento_cliente_pct: pctEventual, descuento_cliente_monto: montoDto, subtotal_neto_final: final, iva_monto: iva, total: r2(final + iva) };
    }
    resultados[m] = c;
    if (pctEventual !== null && eventual_hydrom === true) { sugerencias[m] = []; continue; }

    // Avisos de "sumá N más y llevás X% de descuento" (si falla, el carrito sigue sin avisos)
    const { data: sug } = await admin.rpc('sugerir_descuentos', { p_cliente_id: clienteCalc, p_items: porMoneda[m] });
    sugerencias[m] = Array.isArray(sug) ? sug : [];
  }

  return NextResponse.json({ calculos: resultados, sugerencias });
}
