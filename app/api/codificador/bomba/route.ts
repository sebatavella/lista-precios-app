import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esTecnico } from '@/lib/authz';
import {
  CAUDALES_G1A, ULTIMA_COMBINACION_G1, codigoDeComponentes, codigoConfiguradorBomba, skuBombaG1A,
} from '@/lib/bombas-g1';

const COMP = /^[A-Z0-9]{1,6}$/;

// Reservar el SKU de una bomba G1A: 7.10<giro>.<combinación>.<caudal>
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!esTecnico(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const giro = String(b.giro ?? '').toUpperCase();
  const [eng, toma, cuerpo, tapa] = ['eng', 'toma', 'cuerpo', 'tapa'].map(k => String(b[k] ?? '').trim().toUpperCase());
  const caudal = String(b.caudal ?? '').trim();
  if (!['D', 'I'].includes(giro)) return NextResponse.json({ error: 'Giro inválido' }, { status: 400 });
  if (![eng, toma, cuerpo, tapa].every(x => COMP.test(x))) return NextResponse.json({ error: 'Engranaje, toma, cuerpo y tapa son obligatorios (letras y números, sin espacios)' }, { status: 400 });
  if (!CAUDALES_G1A.includes(caudal)) return NextResponse.json({ error: 'Caudal inválido' }, { status: 400 });

  const admin = createAdminClient();
  // Combinaciones ya creadas desde el panel (después de la 557 oficial)
  const { data: regs } = await admin.from('codificador_skus').select('sku, codigo').eq('familia', 'bombaG1A');
  const nuevas = new Map<string, string>(); // componentes -> código de combinación
  let maxComb = ULTIMA_COMBINACION_G1;
  (regs ?? []).forEach((r: any) => {
    const m = String(r.sku).match(/^7\.10[12]\.(\d{3})\./);
    const c = String(r.codigo ?? '').split('-');
    if (m && c.length === 7 && +m[1] > ULTIMA_COMBINACION_G1) {
      nuevas.set(c.slice(3).join('|'), m[1]);
      maxComb = Math.max(maxComb, +m[1]);
    }
  });
  let comb = codigoDeComponentes(eng, toma, cuerpo, tapa) ?? nuevas.get([eng, toma, cuerpo, tapa].join('|'));
  const esNueva = !comb;
  if (!comb) comb = String(maxComb + 1).padStart(3, '0');

  const codigo = codigoConfiguradorBomba(giro, caudal, eng, toma, cuerpo, tapa);
  const sku = skuBombaG1A(giro, comb, caudal);

  const [{ data: porCodigoReg }, { data: porCodigoProd }, { data: porSkuReg }] = await Promise.all([
    admin.from('codificador_skus').select('sku').eq('codigo', codigo).maybeSingle(),
    admin.from('productos').select('sku').eq('codigo_configurador', codigo).limit(1).maybeSingle(),
    admin.from('codificador_skus').select('sku').eq('sku', sku).maybeSingle(),
  ]);
  const ya = porCodigoReg?.sku ?? porCodigoProd?.sku;
  if (ya) return NextResponse.json({ error: `Esa configuración ya tiene el SKU ${ya}`, sku: ya }, { status: 409 });
  if (porSkuReg) return NextResponse.json({ error: `El SKU ${sku} ya está reservado` }, { status: 409 });

  const nota = String(b.nota ?? '').trim().slice(0, 300) || null;
  const { error } = await admin.from('codificador_skus').insert({ sku, familia: 'bombaG1A', codigo, nota, creado_por: actor.user.id });
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'Otra persona acaba de reservar ese SKU o código. Probá de nuevo.' : error.message }, { status: 409 });

  await admin.from('productos').update({ codigo_configurador: codigo }).eq('sku', sku).is('codigo_configurador', null);
  await admin.from('codificador_log').insert({ accion: 'reservar', sku, detalle: { codigo, nota, combinacion: comb, combinacion_nueva: esNueva }, usuario_id: actor.user.id });
  return NextResponse.json({ ok: true, sku, codigo, combinacion: comb, combinacion_nueva: esNueva });
}
