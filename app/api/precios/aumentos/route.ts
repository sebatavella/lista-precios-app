import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';
import { conDescendientes, etiquetasCategorias, parseCodigos, traerTodos, r2 } from '@/lib/precios';
import { calcularSiguienteVersion } from '@/lib/utils';

export const maxDuration = 60;

async function subirVersion(admin: ReturnType<typeof createAdminClient>, resumen: string, userId: string) {
  const { data: conf } = await admin.from('config').select('value').eq('key', 'lista_version').single();
  const actual = conf?.value?.replace(/"/g, '') || '0';
  const nueva = calcularSiguienteVersion(actual);
  await admin.from('config').upsert({ key: 'lista_version', value: JSON.stringify(nueva) }, { onConflict: 'key' });
  await admin.from('versiones_lista').insert({ version: nueva, resumen_cambios: resumen, creada_por: userId });
  return nueva;
}

async function upsertPrecios(admin: ReturnType<typeof createAdminClient>, rows: any[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from('productos').upsert(rows.slice(i, i + 500), { onConflict: 'sku' });
    if (error) throw error;
  }
}
async function insertHistorial(admin: ReturnType<typeof createAdminClient>, rows: any[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from('historial_precios').insert(rows.slice(i, i + 500));
    if (error) throw error;
  }
}

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso de administrador' }, { status: 403 });
  const admin = createAdminClient();
  const body = await req.json().catch(() => ({}));
  const accion = String(body.accion ?? '');

  try {
    // ---------- Revertir un aumento ya aplicado ----------
    if (accion === 'revertir') {
      const { data: aum } = await admin.from('aumentos').select('id, factor, revertido_at, alcance_texto').eq('id', body.aumento_id).maybeSingle();
      if (!aum) return NextResponse.json({ error: 'Aumento no encontrado' }, { status: 404 });
      const gnombre: string = aum.alcance_texto ?? '';
      if (aum.revertido_at) return NextResponse.json({ error: 'Ese aumento ya fue revertido' }, { status: 400 });

      const hist = await traerTodosHistorial(admin, aum.id);
      const ids = hist.map((h: any) => h.producto_id);
      const actuales = new Map<string, any>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await admin.from('productos').select('id, sku, nombre, origen, moneda, iva_pct, precio_neto').in('id', ids.slice(i, i + 200));
        (data ?? []).forEach((p: any) => actuales.set(p.id, p));
      }
      const rows: any[] = []; const hrows: any[] = []; let omitidos = 0;
      for (const h of hist) {
        const p = actuales.get(h.producto_id);
        // Solo se revierte si el precio sigue siendo el que dejó el aumento (si cambió después, no se pisa)
        if (!p || p.precio_neto === null || r2(Number(p.precio_neto)) !== r2(Number(h.precio_nuevo))) { omitidos++; continue; }
        rows.push({ sku: p.sku, nombre: p.nombre, origen: p.origen, moneda: p.moneda, iva_pct: p.iva_pct, precio_neto: h.precio_anterior });
        hrows.push({ producto_id: p.id, sku: p.sku, precio_anterior: h.precio_nuevo, precio_nuevo: h.precio_anterior, moneda: String(p.moneda), motivo: 'reversión', detalle: `Reversión de aumento ${gnombre}`, aumento_id: aum.id, created_by: actor.user.id });
      }
      await upsertPrecios(admin, rows);
      await insertHistorial(admin, hrows);
      await admin.from('aumentos').update({ revertido_at: new Date().toISOString() }).eq('id', aum.id);
      const nueva = rows.length ? await subirVersion(admin, `Reversión de aumento ${gnombre}: ${rows.length} productos.`, actor.user.id) : null;
      return NextResponse.json({ ok: true, revertidos: rows.length, omitidos, nuevaVersion: nueva });
    }

    // ---------- Vista previa / aplicar ----------
    if (accion !== 'vista_previa' && accion !== 'aplicar') return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
    const factor = Number(body.factor);
    if (!Number.isFinite(factor) || factor < 0.1 || factor > 10)
      return NextResponse.json({ error: 'El factor tiene que estar entre 0,1 y 10 (ej: 1,06 para +6%)' }, { status: 400 });
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(body.fecha ?? '')) ? String(body.fecha) : new Date().toISOString().slice(0, 10);
    const nota = String(body.nota ?? '').trim().slice(0, 200) || null;

    const categoriaIds: string[] = Array.isArray(body.categoria_ids) ? body.categoria_ids.map(String) : [];
    const skus = parseCodigos(Array.isArray(body.skus) ? body.skus.join(' ') : String(body.skus ?? ''));
    const monedaFiltro = body.moneda === 'ARS' || body.moneda === 'USD' ? String(body.moneda) : '';
    if (categoriaIds.length === 0 && skus.length === 0)
      return NextResponse.json({ error: 'Elegí al menos una categoría o pegá una lista de códigos' }, { status: 400 });

    const cats = await traerTodos(admin, 'categorias', 'id, nombre, parent_id');
    const prods = await traerTodos(admin, 'productos', 'id, sku, nombre, origen, moneda, iva_pct, precio_neto, categoria_id, activo');
    const enCategorias = conDescendientes(cats, categoriaIds);
    const skuSet = new Set(skus);
    const etiquetas = etiquetasCategorias(cats);
    const monedaOk = (p: any) => !monedaFiltro || String(p.moneda) === monedaFiltro;
    const delAlcance = prods.filter(p => p.activo && monedaOk(p) && ((p.categoria_id && enCategorias.has(p.categoria_id)) || skuSet.has(p.sku)));
    const conPrecio = delAlcance.filter(p => p.precio_neto !== null);
    const cambios = conPrecio.map(p => ({ p, antes: Number(p.precio_neto), despues: r2(Number(p.precio_neto) * factor) }));
    const conocidos = new Set(prods.map(p => p.sku));
    const noEncontrados = skus.filter(s => !conocidos.has(s));
    const partes: string[] = [];
    if (categoriaIds.length) partes.push(categoriaIds.map(id => etiquetas.get(id) ?? id).join('; '));
    if (skus.length) partes.push(`${skus.length} código(s)`);
    if (monedaFiltro) partes.push(monedaFiltro === 'USD' ? 'solo dólares' : 'solo pesos');
    const alcanceTexto = partes.join(' · ').slice(0, 300);

    if (accion === 'vista_previa') {
      return NextResponse.json({
        vistaPrevia: true, alcance: alcanceTexto, factor, noEncontrados: noEncontrados.slice(0, 20),
        total: cambios.length,
        sinPrecio: delAlcance.length - conPrecio.length,
        pesos: cambios.filter(c => String(c.p.moneda) !== 'USD').length,
        dolares: cambios.filter(c => String(c.p.moneda) === 'USD').length,
        muestra: cambios.slice(0, 12).map(c => ({ sku: c.p.sku, nombre: c.p.nombre, moneda: String(c.p.moneda), antes: c.antes, despues: c.despues })),
      });
    }

    if (cambios.length === 0) return NextResponse.json({ error: 'No hay productos con precio en lo que elegiste.' }, { status: 400 });

    const { data: aum, error: errAum } = await admin.from('aumentos')
      .insert({ categoria_ids: categoriaIds, skus, moneda: monedaFiltro || null, alcance_texto: alcanceTexto, fecha, factor, nota, productos_afectados: cambios.length, aplicado_por: actor.user.id })
      .select('id').single();
    if (errAum || !aum) throw errAum ?? new Error('No se pudo registrar el aumento');

    await upsertPrecios(admin, cambios.map(c => ({
      sku: c.p.sku, nombre: c.p.nombre, origen: c.p.origen, moneda: c.p.moneda, iva_pct: c.p.iva_pct, precio_neto: c.despues,
    })));
    await insertHistorial(admin, cambios.map(c => ({
      producto_id: c.p.id, sku: c.p.sku, precio_anterior: c.antes, precio_nuevo: c.despues, moneda: String(c.p.moneda),
      motivo: 'aumento', detalle: `${alcanceTexto} ×${String(factor).replace('.', ',')}`, aumento_id: aum.id, created_by: actor.user.id,
    })));
    const nueva = await subirVersion(admin, `Aumento ×${String(factor).replace('.', ',')} (${alcanceTexto.slice(0, 120)}): ${cambios.length} productos.`, actor.user.id);
    return NextResponse.json({ ok: true, aumento_id: aum.id, total: cambios.length, nuevaVersion: nueva });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Error' }, { status: 500 });
  }
}

async function traerTodosHistorial(admin: ReturnType<typeof createAdminClient>, aumentoId: string) {
  const todos: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from('historial_precios')
      .select('id, producto_id, precio_anterior, precio_nuevo').eq('aumento_id', aumentoId).in('motivo', ['aumento', 'costo']).order('id').range(from, from + 999);
    if (error) throw error;
    todos.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return todos;
}
