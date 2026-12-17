import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { productoSchema } from '@/lib/schemas';
import { resolverCategoriaJerarquica } from '@/lib/categorias';
import { calcularSiguienteVersion } from '@/lib/utils';
import { derivarCodigoBombaG1A } from '@/lib/bombas-g1';

export const maxDuration = 60;

type Modo = 'completo' | 'solo_precios' | 'solo_nuevos';

// Trae TODOS los productos (Supabase corta en 1000 filas por consulta)
async function traerProductos(admin: ReturnType<typeof createAdminClient>) {
  const todos: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('productos')
      .select('id, sku, nombre, origen, moneda, precio_neto, iva_pct, activo, codigo_configurador')
      .order('sku')
      .range(from, from + 999);
    if (error) throw error;
    todos.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return todos;
}

async function upsertEnLotes(admin: ReturnType<typeof createAdminClient>, rows: any[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from('productos').upsert(rows.slice(i, i + 500), { onConflict: 'sku' });
    if (error) throw error;
  }
}

export async function POST(req: Request) {
  const supabaseUser = await createClient();
  const { data: { user } } = await supabaseUser.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

  const admin = createAdminClient();
  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  if (!prof || prof.rol !== 'admin') {
    return NextResponse.json({ error: 'Sin permiso de administrador' }, { status: 403 });
  }

  const body = await req.json();
  const { productos, resumenCambios } = body;
  const modo: Modo = body.modo === 'solo_precios' ? 'solo_precios' : body.modo === 'solo_nuevos' ? 'solo_nuevos' : 'completo';
  const vistaPrevia: boolean = body.vistaPrevia === true;

  if (!Array.isArray(productos) || productos.length === 0)
    return NextResponse.json({ error: 'Sin productos' }, { status: 400 });

  // 1. Validamos y normalizamos filas del Excel
  const errores: Array<{ sku: string; error: string }> = [];
  const validos = new Map<string, ReturnType<typeof productoSchema.parse>>();
  for (const raw of productos) {
    const normalized: any = {};
    for (const key of Object.keys(raw)) {
      normalized[key.trim().toLowerCase().replace(/\s+/g, '')] = raw[key];
    }
    // Celdas vacías -> null (evita que "" rompa la validación de imagen_url, etc.)
    for (const k of Object.keys(normalized)) if (normalized[k] === '') normalized[k] = null;
    const parsed = productoSchema.safeParse(normalized);
    if (!parsed.success) {
      errores.push({ sku: String(normalized?.sku ?? '?'), error: parsed.error.issues.map(i => i.message).join(', ') });
      continue;
    }
    if (!validos.has(parsed.data.sku)) validos.set(parsed.data.sku, parsed.data);
  }
  if (validos.size === 0) return NextResponse.json({ error: 'Ningún producto válido', errores }, { status: 400 });

  // 2. Comparamos contra lo que hay en la base
  let existentes: any[];
  try { existentes = await traerProductos(admin); }
  catch (e: any) { return NextResponse.json({ error: `No se pudo leer productos: ${e.message}` }, { status: 500 }); }
  const porSku = new Map(existentes.map(p => [p.sku, p]));

  const nuevos: string[] = [];
  const cambiosPrecio: Array<{ sku: string; nombre: string; antes: number | null; despues: number | null; moneda: string; pct: number | null }> = [];
  let sinCambios = 0;
  let nuevosIgnorados = 0;
  let yaExisten = 0;

  for (const [sku, p] of validos) {
    const ex = porSku.get(sku);
    if (!ex) {
      if (modo === 'solo_precios') nuevosIgnorados++; else nuevos.push(sku);
      continue;
    }
    if (modo === 'solo_nuevos') { yaExisten++; continue; } // no se toca lo que ya existe
    const antes = ex.precio_neto === null ? null : Number(ex.precio_neto);
    const cambia = antes !== p.precio_neto || ex.moneda !== p.moneda || Number(ex.iva_pct) !== Number(p.iva_pct);
    if (cambia) {
      cambiosPrecio.push({
        sku, nombre: ex.nombre, antes, despues: p.precio_neto, moneda: p.moneda,
        pct: antes && p.precio_neto !== null ? Math.round(((p.precio_neto - antes) / antes) * 1000) / 10 : null,
      });
    } else sinCambios++;
  }

  const aDesactivar = modo === 'completo'
    ? existentes.filter(p => p.activo && !validos.has(p.sku))
    : [];
  const aReactivar = modo === 'completo'
    ? existentes.filter(p => !p.activo && validos.has(p.sku)).length
    : 0;

  // 3. Vista previa: no escribe nada
  if (vistaPrevia) {
    return NextResponse.json({
      vistaPrevia: true,
      modo,
      total: validos.size,
      nuevos: nuevos.length,
      muestraNuevos: nuevos.slice(0, 15),
      cambiosPrecio: cambiosPrecio.length,
      muestraCambios: cambiosPrecio.slice(0, 20),
      sinCambios,
      nuevosIgnorados,
      yaExisten,
      reactivar: aReactivar,
      desactivar: aDesactivar.length,
      muestraDesactivar: aDesactivar.slice(0, 30).map(p => ({ sku: p.sku, nombre: p.nombre })),
      errores,
    });
  }

  const fechaImport = new Date().toISOString();

  if (modo === 'solo_precios') {
    // Solo actualiza precio / moneda / IVA de productos que ya existen
    const rows = [...validos.values()]
      .filter(p => porSku.has(p.sku))
      .map(p => {
        const ex = porSku.get(p.sku)!;
        return {
          sku: p.sku, nombre: ex.nombre, origen: ex.origen,
          precio_neto: p.precio_neto, moneda: p.moneda, iva_pct: p.iva_pct,
          fecha_ultima_importacion: fechaImport,
        };
      });
    try { await upsertEnLotes(admin, rows); }
    catch (e: any) { return NextResponse.json({ error: e.message, errores }, { status: 500 }); }
  } else {
    // Importación completa: resolvemos categorías y hacemos upsert
    // Códigos reservados en el Codificador (se usan si la hoja no trae código para ese SKU)
    const codigosRegistro = new Map<string, string>();
    {
      const { data: regs } = await admin.from('codificador_skus').select('sku, codigo').not('codigo', 'is', null);
      (regs ?? []).forEach((r: any) => codigosRegistro.set(r.sku, r.codigo));
    }
    // Códigos de configurador ya usados en esta importación (para no repetir uno derivado)
    const codigosUsados = new Set<string>();
    for (const p of validos.values()) if (p.codigo_configurador) codigosUsados.add(p.codigo_configurador.trim());
    // Bombas G1A: si el SKU sigue la designación oficial y el nombre lo confirma, se deduce el código
    const codigoDerivado = (sku: string, nombre: string) => {
      const c = derivarCodigoBombaG1A(sku, nombre);
      if (!c || codigosUsados.has(c)) return null;
      codigosUsados.add(c);
      return c;
    };
    const catCache = new Map<string, string | null>();
    const conImagen: any[] = [];
    const sinImagen: any[] = [];
    const aProcesar = [...validos.values()].filter(p => modo === 'completo' || !porSku.has(p.sku));
    for (const p of aProcesar) {
      let categoria_id: string | null = null;
      if (p.categoria) {
        if (catCache.has(p.categoria)) categoria_id = catCache.get(p.categoria)!;
        else {
          try {
            categoria_id = null;
            // En "solo nuevos", un nombre sin "/" se busca tal cual entre las categorías existentes (sin crear duplicadas)
            if (modo === 'solo_nuevos' && !p.categoria.includes('/')) {
              const { data: coinc } = await admin.from('categorias').select('id').eq('nombre', p.categoria.trim());
              if (coinc && coinc.length === 1) categoria_id = coinc[0].id;
              else if (coinc && coinc.length > 1) throw new Error(`"${p.categoria}" existe más de una vez en el árbol; indicá la ruta completa con "/"`);
            }
            if (!categoria_id) categoria_id = await resolverCategoriaJerarquica(admin, p.categoria);
            catCache.set(p.categoria, categoria_id);
          } catch (e: any) {
            errores.push({ sku: p.sku, error: `Categoría: ${e.message ?? e}` });
            continue;
          }
        }
      }
      const row: any = {
        sku: p.sku, nombre: p.nombre, descripcion: p.descripcion ?? null,
        categoria_id, tipo: p.tipo ?? null, origen: p.origen, moneda: p.moneda,
        precio_neto: p.precio_neto, iva_pct: p.iva_pct, activo: true,
        // Si la hoja no trae código, se conserva el que ya tenga el producto (ej. cargado desde Solicitudes)
        codigo_configurador: p.codigo_configurador ? p.codigo_configurador.trim() : (porSku.get(p.sku)?.codigo_configurador ?? codigosRegistro.get(p.sku) ?? codigoDerivado(p.sku, p.nombre)),
        fecha_ultima_importacion: fechaImport,
      };
      // Si el Excel no trae imagen, NO tocamos la que ya tiene el producto
      if (p.imagen_url) { row.imagen_url = p.imagen_url; conImagen.push(row); }
      else sinImagen.push(row);
    }
    try {
      await upsertEnLotes(admin, conImagen);
      await upsertEnLotes(admin, sinImagen);
    } catch (e: any) {
      return NextResponse.json({ error: e.message, errores }, { status: 500 });
    }

    // Desactivamos los que ya no están
    const ids = aDesactivar.map(p => p.id);
    for (let i = 0; i < ids.length; i += 100) {
      await admin.from('productos').update({ activo: false }).in('id', ids.slice(i, i + 100));
    }
  }

  // Versión de la lista
  const { data: configActual } = await admin.from('config').select('value').eq('key', 'lista_version').single();
  const versionActual = configActual?.value?.replace(/"/g, '') || '0';
  const nuevaVersion = calcularSiguienteVersion(versionActual);
  await admin.from('config').upsert({ key: 'lista_version', value: JSON.stringify(nuevaVersion) }, { onConflict: 'key' });
  await admin.from('versiones_lista').insert({
    version: nuevaVersion,
    resumen_cambios: resumenCambios ||
      (modo === 'solo_precios'
        ? `Actualización de precios: ${cambiosPrecio.length} productos.`
        : modo === 'solo_nuevos'
          ? `Productos nuevos: ${nuevos.length}.`
          : `Actualización masiva: ${validos.size} productos.`),
    creada_por: user.id,
  });

  return NextResponse.json({
    modo,
    upserted: modo === 'solo_precios' ? cambiosPrecio.length + sinCambios : modo === 'solo_nuevos' ? nuevos.length : validos.size,
    nuevos: nuevos.length,
    preciosActualizados: cambiosPrecio.length,
    desactivados: aDesactivar.length,
    nuevaVersion,
    errores,
  });
}
