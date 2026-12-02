import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';
import { CONFIGURADOR_KEYS, configuradorPorKey } from '@/lib/configuradores';
import { enviarMail, esc, APP_URL } from '@/lib/mail';

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const configurador = String(b.configurador ?? '');
  const codigo = String(b.codigo ?? '').trim().toUpperCase();
  const accion = b.accion === 'rechazar' ? 'rechazar' : 'crear';
  if (!CONFIGURADOR_KEYS.includes(configurador as any) || !codigo)
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

  const admin = createAdminClient();
  const cfg = configuradorPorKey(configurador)!;
  let producto_id: string | null = null;
  let estado: 'resuelta' | 'rechazada' = 'rechazada';
  let motivo: string | null = null;

  if (accion === 'rechazar') {
    motivo = String(b.motivo ?? '').trim().slice(0, 300) || null;
  } else {
    const sku = String(b.sku ?? '').trim();
    const nombre = String(b.nombre ?? '').trim().slice(0, 300);
    const moneda = b.moneda === 'USD' ? 'USD' : 'ARS';
    const precio = Number(b.precio_neto);
    const iva = Number(b.iva_pct ?? 21);
    const categoria_id = b.categoria_id ? String(b.categoria_id) : null;
    if (!sku) return NextResponse.json({ error: 'Falta el SKU' }, { status: 400 });
    if (!nombre) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
    if (!Number.isFinite(precio) || precio < 0) return NextResponse.json({ error: 'Precio inválido' }, { status: 400 });
    if (!Number.isFinite(iva) || iva < 0 || iva > 100) return NextResponse.json({ error: 'IVA inválido' }, { status: 400 });

    // El código tiene que ser único entre los productos activos (los configuradores usan .single())
    const { data: conCodigo } = await admin.from('productos').select('id, sku').eq('codigo_configurador', codigo);
    const otro = (conCodigo ?? []).find(p => p.sku !== sku);
    if (otro) return NextResponse.json({ error: `Ese código ya lo tiene el SKU ${otro.sku}` }, { status: 409 });

    const { data: existente } = await admin.from('productos').select('id').eq('sku', sku).maybeSingle();
    if (existente) {
      const { error } = await admin.from('productos').update({
        codigo_configurador: codigo, activo: true, moneda, precio_neto: precio, iva_pct: iva,
      }).eq('id', existente.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      producto_id = existente.id;
    } else {
      const { data, error } = await admin.from('productos').insert({
        sku, nombre, descripcion: nombre, categoria_id, origen: 'Indistinto', moneda,
        precio_neto: precio, iva_pct: iva, activo: true, codigo_configurador: codigo,
      }).select('id').single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      producto_id = data.id;
    }
    estado = 'resuelta';
  }

  const { data: filas, error: errUpd } = await admin.from('solicitudes_configurador')
    .update({ estado, producto_id, motivo_rechazo: motivo, resuelta_at: new Date().toISOString() })
    .eq('configurador', configurador).eq('codigo', codigo).eq('estado', 'pendiente')
    .select('cliente_id');
  if (errUpd) return NextResponse.json({ error: errUpd.message }, { status: 500 });

  // Avisamos a cada cliente que la pidió (si falla el mail, no rompe nada)
  let avisados = 0;
  const ids = [...new Set((filas ?? []).map(f => f.cliente_id).filter(Boolean))] as string[];
  if (ids.length) {
    const { data: clientes } = await admin.from('clientes').select('email').in('id', ids);
    for (const c of clientes ?? []) {
      try {
        await enviarMail({
          to: c.email,
          subject: estado === 'resuelta' ? `Ya está disponible: ${codigo}` : `Sobre tu solicitud ${codigo}`,
          html: estado === 'resuelta'
            ? `<p>La combinación <b>${esc(codigo)}</b> que solicitaste ya está disponible con su precio.</p>
               <p><a href="${APP_URL}${cfg.href}">Volver al configurador</a> y buscala de nuevo.</p>`
            : `<p>No pudimos cargar la combinación <b>${esc(codigo)}</b>.${motivo ? ` Motivo: ${esc(motivo)}` : ''}</p>
               <p>Consultá con tu vendedor.</p>`,
        });
        avisados++;
      } catch { /* sigue con el siguiente */ }
    }
  }
  return NextResponse.json({ ok: true, resueltas: filas?.length ?? 0, avisados });
}
