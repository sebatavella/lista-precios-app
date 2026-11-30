import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { productoSchema } from '@/lib/schemas';
import { resolverCategoriaJerarquica } from '@/lib/categorias';
import { calcularSiguienteVersion } from '@/lib/utils';

export async function POST(req: Request) {
  // 1. Verificamos quién es el usuario con el cliente normal
  const supabaseUser = await createClient();
  const { data: { user } } = await supabaseUser.auth.getUser();
  
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  // 2. Usamos el cliente Admin para verificar el rol y hacer el insert
  const admin = createAdminClient();
  
  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  if (!prof || !['admin', 'supervisor'].includes(prof.rol)) {
    return NextResponse.json({ error: 'Sin permiso de administrador' }, { status: 403 });
  }

  const { productos, resumenCambios } = await req.json();
  if (!Array.isArray(productos) || productos.length === 0)
    return NextResponse.json({ error: 'Sin productos' }, { status: 400 });

  const catCache = new Map<string, string | null>();
  const rows: any[] = [];
  const errores: Array<{ sku: string; error: string }> = [];
  const skusEnExcel = new Set<string>();
  const fechaImport = new Date().toISOString();

  // 3. Procesamos las filas
  for (const raw of productos) {
    console.log("Fila cruda del Excel:", raw);
    // Normalizamos las claves (quitamos espacios y pasamos a minúsculas)
    const normalized: any = {};
    for (const key in raw) {
      if (Object.prototype.hasOwnProperty.call(raw, key)) {
        const cleanKey = key.trim().toLowerCase().replace(/\s+/g, '');
        normalized[cleanKey] = raw[key];
      }
    }

    let p;
    try { 
      p = productoSchema.parse(normalized); 
    } 
    catch (e: any) { 
      errores.push({ sku: normalized?.sku ?? '?', error: e.message }); 
      continue; 
    }

    if (skusEnExcel.has(p.sku)) continue; 
    skusEnExcel.add(p.sku);

    let categoria_id: string | null = null;
    if (p.categoria) {
      const key = p.categoria;
      if (catCache.has(key)) categoria_id = catCache.get(key)!;
      else {
        try {
          categoria_id = await resolverCategoriaJerarquica(admin, p.categoria);
          catCache.set(key, categoria_id);
        } catch (e: any) {
          errores.push({ sku: p.sku, error: `Categoría: ${e.message}` });
          continue;
        }
      }
    }

    rows.push({
      sku: p.sku, 
      nombre: p.nombre, 
      descripcion: p.descripcion ?? null,
      categoria_id, 
      tipo: p.tipo ?? null, 
      origen: p.origen, 
      moneda: p.moneda,
      precio_neto: p.precio_neto, 
      iva_pct: p.iva_pct,
      imagen_url: p.imagen_url ?? null, 
      activo: true,
      codigo_configurador: p.codigo_configurador ? p.codigo_configurador.trim() : null,
      fecha_ultima_importacion: fechaImport
    });
  }

  if (rows.length === 0) {
    return NextResponse.json({ error: 'Ningún producto válido', errores }, { status: 400 });
  }
  // ANTES DEL PASO 4
  console.log("Datos a insertar:", JSON.stringify(rows.filter(r => r.codigo_configurador), null, 2));

  // 4. Insertamos usando el cliente Admin (salta RLS)
  const { error: errUpsert } = await admin.from('productos').upsert(rows, { onConflict: 'sku' });
  if (errUpsert) return NextResponse.json({ error: errUpsert.message, errores }, { status: 500 });

  // 5. Desactivamos los que ya no están
  const { data: todos } = await admin.from('productos').select('id, sku');
  const aDesactivar = (todos ?? []).filter(p => !skusEnExcel.has(p.sku)).map(p => p.id);

  if (aDesactivar.length > 0) {
    for (let i = 0; i < aDesactivar.length; i += 100) {
      await admin.from('productos').update({ activo: false })
        .in('id', aDesactivar.slice(i, i + 100));
    }
  }

  // 6. Actualizamos versión
  const { data: configActual } = await admin.from('config').select('value').eq('key', 'lista_version').single();
  const versionActual = configActual?.value?.replace(/"/g, '') || '0';
  const nuevaVersion = calcularSiguienteVersion(versionActual);

  await admin.from('config').upsert({ key: 'lista_version', value: JSON.stringify(nuevaVersion) }, { onConflict: 'key' });

  await admin.from('versiones_lista').insert({
    version: nuevaVersion,
    resumen_cambios: resumenCambios || `Actualización masiva: ${rows.length} productos.`,
    creada_por: user.id
  });

  return NextResponse.json({
    upserted: rows.length,
    desactivados: aDesactivar.length,
    nuevaVersion,
    errores
  });
}