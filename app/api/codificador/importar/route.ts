import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, puedeGestionarCodigos } from '@/lib/authz';
import { VCE40, decodificarVCE, skuValidoVCE } from '@/lib/codificador';

// Separa una línea CSV respetando comillas
function parseLinea(l: string): string[] {
  const out: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i];
    if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

// Carga masiva de SKU ya existentes. Texto CSV: sku,codigo,nota (el código puede ir vacío). Solo admin.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !puedeGestionarCodigos(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { texto } = await req.json().catch(() => ({}));
  const lineas = String(texto ?? '').replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const admin = createAdminClient();

  const { data: reg } = await admin.from('codificador_skus').select('sku, codigo');
  const skus = new Set((reg ?? []).map(r => r.sku));
  const codigos = new Set((reg ?? []).map(r => r.codigo).filter(Boolean));

  const nuevos: any[] = []; const rechazadas: { linea: string; motivo: string }[] = [];
  for (const l of lineas) {
    if (/^sku\s*,/i.test(l)) continue; // encabezado
    const m = parseLinea(l);
    const [sku, codigo = '', nota = ''] = m;
    if (!skuValidoVCE(sku ?? '')) { rechazadas.push({ linea: l, motivo: 'SKU fuera del formato 9.134.0N0.XXX' }); continue; }
    if (skus.has(sku)) { rechazadas.push({ linea: l, motivo: 'SKU ya registrado' }); continue; }
    if (codigo) {
      const d = decodificarVCE(codigo);
      if (!d || d.errores.length) { rechazadas.push({ linea: l, motivo: 'Código inválido: ' + (d?.errores.join('; ') ?? 'formato') }); continue; }
      if (codigos.has(codigo.toUpperCase())) { rechazadas.push({ linea: l, motivo: 'Código repetido' }); continue; }
      codigos.add(codigo.toUpperCase());
    }
    skus.add(sku);
    nuevos.push({ sku, familia: VCE40.key, codigo: codigo ? codigo.toUpperCase() : null, nota: nota || null, creado_por: actor.user.id });
  }
  if (nuevos.length) {
    const { error } = await admin.from('codificador_skus').insert(nuevos);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await admin.from('codificador_log').insert({ accion: 'importar', detalle: { cantidad: nuevos.length }, usuario_id: actor.user.id });
  }
  return NextResponse.json({ ok: true, agregados: nuevos.length, rechazadas });
}
