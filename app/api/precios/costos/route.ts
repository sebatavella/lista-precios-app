import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';
import { traerTodos, r2, parseNumeroAR, calcularLista, margenDeCategoria, descuentosMaximos, CADENA_DEFAULT } from '@/lib/precios';
import { calcularSiguienteVersion } from '@/lib/utils';

export const maxDuration = 60;

async function leerCadena(admin: any): Promise<number[]> {
  const { data } = await admin.from('config').select('value').eq('key', 'precios_cadena').maybeSingle();
  const v = data?.value;
  return Array.isArray(v) && v.length && v.every((n: any) => Number(n) > 0 && Number(n) <= 1) ? v.map(Number) : CADENA_DEFAULT;
}

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) return NextResponse.json({ error: 'Sin permiso de administrador' }, { status: 403 });
  const admin = createAdminClient();
  const body = await req.json().catch(() => ({}));
  const accion = String(body.accion ?? '');

  try {
    // ---- Cadena de descuentos (0,65 / 0,9 / 0,82) ----
    if (accion === 'guardar_cadena') {
      const cadena = (Array.isArray(body.cadena) ? body.cadena : []).map(Number);
      if (!cadena.length || cadena.some((n: number) => !Number.isFinite(n) || n <= 0 || n > 1))
        return NextResponse.json({ error: 'Cada factor tiene que estar entre 0 y 1 (ej: 0,65)' }, { status: 400 });
      const { error } = await admin.from('config').upsert({ key: 'precios_cadena', value: cadena }, { onConflict: 'key' });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ---- Margen de una categoría ----
    if (accion === 'margen_categoria') {
      const m = body.margen === null || body.margen === '' ? null : Number(body.margen);
      if (m !== null && (!Number.isFinite(m) || m <= 0 || m > 20)) return NextResponse.json({ error: 'Margen inválido' }, { status: 400 });
      const { error } = await admin.from('categorias').update({ margen: m }).eq('id', body.categoria_id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (accion !== 'vista_previa' && accion !== 'aplicar') return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
    const filas: any[] = Array.isArray(body.filas) ? body.filas : [];
    if (!filas.length) return NextResponse.json({ error: 'El archivo no tiene filas' }, { status: 400 });
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(body.fecha ?? '')) ? String(body.fecha) : new Date().toISOString().slice(0, 10);

    const [cats, prods, grupos, grupoCats, reglas, cadena] = await Promise.all([
      traerTodos(admin, 'categorias', 'id, nombre, parent_id, margen'),
      traerTodos(admin, 'productos', 'id, sku, nombre, origen, moneda, iva_pct, precio_neto, categoria_id, activo, margen'),
      admin.from('grupos_descuento').select('id').eq('activo', true).then(r => r.data ?? []),
      traerTodos(admin, 'grupo_categorias', 'grupo_id, categoria_id', 'grupo_id'),
      traerTodos(admin, 'reglas_descuento', 'grupo_id, origen, descuento_pct, activo', 'id').then(r => r.filter((x: any) => x.activo && x.grupo_id)),
      leerCadena(admin),
    ]);
    const porSku = new Map(prods.map(p => [p.sku, p]));
    const dtos = descuentosMaximos(cats, grupos as any, grupoCats, reglas, prods);

    const errores: { sku: string; error: string }[] = [];
    const ok: { p: any; costo: number; margen: number; margenPropio: number | null; dto: number; antes: number | null; despues: number }[] = [];
    const vistos = new Set<string>();
    for (const f of filas) {
      const sku = String(f.sku ?? '').trim();
      if (!sku) continue;
      if (vistos.has(sku)) { errores.push({ sku, error: 'Código repetido en el archivo (se usa la primera fila)' }); continue; }
      vistos.add(sku);
      const p = porSku.get(sku);
      if (!p) { errores.push({ sku, error: 'No existe en la lista' }); continue; }
      const costo = parseNumeroAR(f.costo);
      if (!Number.isFinite(costo) || costo <= 0) { errores.push({ sku, error: 'Costo inválido' }); continue; }
      const mon = String(f.moneda ?? '').trim().toUpperCase();
      if (mon && (mon === 'USD' || mon === 'ARS') && mon !== String(p.moneda)) { errores.push({ sku, error: `El producto está en ${p.moneda} y el archivo dice ${mon}` }); continue; }
      const dto = dtos.get(p.id) ?? 0;
      if (dto >= 100) { errores.push({ sku, error: 'Descuento máximo inválido' }); continue; }
      let mFila = f.margen === undefined || f.margen === null || f.margen === '' ? null : parseNumeroAR(f.margen);
      // Sin margen pero con precio actual: el margen sale de ese precio (carga inicial)
      if (mFila === null) {
        const pr = f.precio === undefined || f.precio === null || f.precio === '' ? NaN : parseNumeroAR(f.precio);
        if (Number.isFinite(pr) && pr > 0) mFila = Math.round(((pr * cadena.reduce((a, c) => a * c, 1) * (1 - dto / 100)) / costo) * 1000) / 1000;
      }
      if (mFila !== null && (!Number.isFinite(mFila) || mFila <= 0 || mFila > 20)) { errores.push({ sku, error: 'Margen inválido' }); continue; }
      const margenPropio = mFila ?? (p.margen !== null && p.margen !== undefined ? Number(p.margen) : null);
      const margen = margenPropio ?? margenDeCategoria(cats, p.categoria_id);
      if (margen === null) { errores.push({ sku, error: 'Sin margen: cargalo en la categoría o en la columna margen' }); continue; }
      ok.push({ p, costo, margen, margenPropio: mFila, dto, antes: p.precio_neto === null ? null : Number(p.precio_neto), despues: calcularLista(costo, margen, cadena, dto) });
    }

    if (accion === 'vista_previa') {
      return NextResponse.json({
        vistaPrevia: true, cadena, total: ok.length, errores: errores.slice(0, 100), totalErrores: errores.length,
        muestra: ok.slice(0, 60).map(x => ({ sku: x.p.sku, nombre: x.p.nombre, moneda: String(x.p.moneda), costo: x.costo, margen: x.margen, dto: x.dto, antes: x.antes, despues: x.despues })),
      });
    }

    if (!ok.length) return NextResponse.json({ error: 'No hay filas válidas para aplicar', errores: errores.slice(0, 100) }, { status: 400 });

    const { data: lote, error: errLote } = await admin.from('aumentos')
      .insert({ categoria_ids: [], skus: [], moneda: null, alcance_texto: `Carga de costos: ${ok.length} productos`, fecha, factor: 1, nota: 'costos', productos_afectados: ok.length, aplicado_por: actor.user.id })
      .select('id').single();
    if (errLote || !lote) throw errLote ?? new Error('No se pudo registrar la carga');

    const filasUp = ok.map(x => ({
      sku: x.p.sku, nombre: x.p.nombre, origen: x.p.origen, moneda: x.p.moneda, iva_pct: x.p.iva_pct,
      precio_neto: x.despues, costo: x.costo, costo_fecha: fecha, ...(x.margenPropio !== null ? { margen: x.margenPropio } : {}),
    }));
    for (let i = 0; i < filasUp.length; i += 500) {
      const { error } = await admin.from('productos').upsert(filasUp.slice(i, i + 500), { onConflict: 'sku' });
      if (error) throw error;
    }
    const hist = ok.map(x => ({
      producto_id: x.p.id, sku: x.p.sku, precio_anterior: x.antes, precio_nuevo: x.despues, moneda: String(x.p.moneda), motivo: 'costo',
      detalle: `Costo ${x.costo} × margen ${x.margen}${x.dto ? ` · dto. cant. ${x.dto}%` : ''}`, aumento_id: lote.id, created_by: actor.user.id,
    }));
    for (let i = 0; i < hist.length; i += 500) {
      const { error } = await admin.from('historial_precios').insert(hist.slice(i, i + 500));
      if (error) throw error;
    }
    const { data: conf } = await admin.from('config').select('value').eq('key', 'lista_version').single();
    const nueva = calcularSiguienteVersion(conf?.value?.replace(/"/g, '') || '0');
    await admin.from('config').upsert({ key: 'lista_version', value: JSON.stringify(nueva) }, { onConflict: 'key' });
    await admin.from('versiones_lista').insert({ version: nueva, resumen_cambios: `Carga de costos: ${ok.length} productos recalculados.`, creada_por: actor.user.id });
    return NextResponse.json({ ok: true, total: ok.length, errores: errores.slice(0, 100), totalErrores: errores.length, nuevaVersion: nueva });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Error' }, { status: 500 });
  }
}
