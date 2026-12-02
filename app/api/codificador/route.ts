import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esTecnico, puedeGestionarCodigos } from '@/lib/authz';
import { VCE40, faltantesVCE, codigoVCE, skuValidoVCE, siguienteSku, type ConfigVCE } from '@/lib/codificador';

// Todos los SKU ya usados en el grupo VCE (registro + lista de precios)
async function skusUsados(admin: ReturnType<typeof createAdminClient>) {
  const [{ data: reg }, { data: prods }] = await Promise.all([
    admin.from('codificador_skus').select('sku').like('sku', VCE40.prefijoSku + '.%'),
    admin.from('productos').select('sku').like('sku', VCE40.prefijoSku + '.%'),
  ]);
  return [...(reg ?? []), ...(prods ?? [])].map(r => r.sku as string);
}

// Reservar un SKU para una configuración
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!esTecnico(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const c = b.config as ConfigVCE;
  if (!c || !Array.isArray(c.cuerpos)) return NextResponse.json({ error: 'Configuración inválida' }, { status: 400 });
  const faltan = faltantesVCE(c);
  if (faltan.length) return NextResponse.json({ error: 'Falta elegir: ' + faltan.join(', ') }, { status: 400 });
  if (c.cuerpos.length > VCE40.maxCuerpos) return NextResponse.json({ error: 'Demasiados cuerpos' }, { status: 400 });
  const codigo = codigoVCE(c);
  // el código tiene que armarse solo con opciones válidas
  const { decodificarVCE } = await import('@/lib/codificador');
  const dec = decodificarVCE(codigo);
  if (!dec || dec.errores.length) return NextResponse.json({ error: (dec?.errores ?? ['Código inválido']).join('; ') }, { status: 400 });

  const admin = createAdminClient();
  const [{ data: enReg }, { data: enProd }] = await Promise.all([
    admin.from('codificador_skus').select('sku').eq('codigo', codigo).maybeSingle(),
    admin.from('productos').select('sku').eq('codigo_configurador', codigo).limit(1).maybeSingle(),
  ]);
  const yaExiste = enReg?.sku ?? enProd?.sku;
  if (yaExiste) return NextResponse.json({ error: `Esa configuración ya tiene el SKU ${yaExiste}`, sku: yaExiste }, { status: 409 });

  const usados = await skusUsados(admin);
  let sku = String(b.sku ?? '').trim();
  if (sku) {
    const v = skuValidoVCE(sku);
    if (!v || v.cuerpos !== c.cuerpos.length) return NextResponse.json({ error: `El SKU debe ser 9.134.${String(c.cuerpos.length * 10).padStart(3, '0')}.XXX` }, { status: 400 });
    if (usados.includes(sku)) return NextResponse.json({ error: `El SKU ${sku} ya está usado` }, { status: 409 });
  } else {
    sku = siguienteSku(VCE40.prefijoSku, c.cuerpos.length, usados).sku;
  }

  const nota = String(b.nota ?? '').trim().slice(0, 300) || null;
  const { error } = await admin.from('codificador_skus').insert({ sku, familia: VCE40.key, codigo, nota, creado_por: actor.user.id });
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'Otra persona acaba de reservar ese SKU o código. Probá de nuevo.' : error.message }, { status: 409 });

  // Si el producto ya está en la lista y no tiene código, se lo asignamos
  await admin.from('productos').update({ codigo_configurador: codigo }).eq('sku', sku).is('codigo_configurador', null);
  await admin.from('codificador_log').insert({ accion: 'reservar', sku, detalle: { codigo, nota }, usuario_id: actor.user.id });
  return NextResponse.json({ ok: true, sku, codigo });
}

// Anular una reserva (solo admin)
export async function DELETE(req: Request) {
  const actor = await getActor();
  if (!actor || !puedeGestionarCodigos(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { sku } = await req.json().catch(() => ({}));
  if (!sku) return NextResponse.json({ error: 'Falta el SKU' }, { status: 400 });
  const admin = createAdminClient();
  const { data: fila } = await admin.from('codificador_skus').select('sku, codigo').eq('sku', sku).maybeSingle();
  if (!fila) return NextResponse.json({ error: 'No está en el registro' }, { status: 404 });
  const { error } = await admin.from('codificador_skus').delete().eq('sku', sku);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // si el producto de la lista tenía este código (puesto por el registro), se lo sacamos
  await admin.from('productos').update({ codigo_configurador: null }).eq('sku', sku).eq('codigo_configurador', fila.codigo);
  await admin.from('codificador_log').insert({ accion: 'anular', sku, detalle: { codigo: fila.codigo }, usuario_id: actor.user.id });
  return NextResponse.json({ ok: true });
}
