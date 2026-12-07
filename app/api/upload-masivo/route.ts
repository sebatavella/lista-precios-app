import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validarImagen, skuDesdeNombreArchivo } from '@/lib/archivos';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  // Verificar que sea admin
  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  if (!prof || !['admin', 'supervisor', 'ingenieria'].includes(prof.rol)) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const formData = await req.formData();
  const file = formData.get('file') as File;

  const v = validarImagen(file);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  // El nombre del archivo (sin la extensión final) es el SKU. Los SKU llevan puntos
  // (ej: "7.202.512.022.jpg"), así que solo se quita la última extensión.
  // También sirve un patrón con grupos "xxx": "7.202.xxx.xxx.jpg" aplica la misma foto a
  // todos los SKU que empiezan con 7.202 y todavía no tienen foto (salvo que se pida pisarlas).
  // Si el nombre trae la descripción después del SKU ("7.202.512.022 BG1A D 22.jpg"), se ignora.
  const nombreArchivo = file.name;
  const sku = skuDesdeNombreArchivo(nombreArchivo);
  if (!sku) return NextResponse.json({ error: 'El archivo no tiene nombre' }, { status: 400 });
  const esPatron = sku.split('.').some(seg => /^x+$/i.test(seg));
  const sobrescribir = formData.get('sobrescribir') === '1';

  // Generar un nombre único para el archivo en Storage
  const fileName = `${Date.now()}-${sku.replace(/[^\w.-]/g, '_')}.${v.ext}`;

  // 1. Subir a Supabase Storage
  const { error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: v.tipo });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  // 2. Obtener URL pública
  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  // 3. Actualizar el/los producto(s) en la base de datos
  // Foto de familia (patrón xxx) = imagen genérica ilustrativa; foto por SKU exacto = imagen propia.
  let q = admin.from('productos').update({ imagen_url: urlData.publicUrl, imagen_generica: esPatron });
  if (esPatron) {
    const like = sku.split('.').map(seg => (/^x+$/i.test(seg) ? '%' : seg)).join('.');
    q = q.like('sku', like);
    if (!sobrescribir) q = q.is('imagen_url', null);
  } else {
    q = q.eq('sku', sku);
  }
  const { data: actualizados, error: dbError } = await q.select('id');

  if (dbError) {
    await admin.storage.from('productos').remove([fileName]);
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }
  if (!actualizados || actualizados.length === 0) {
    await admin.storage.from('productos').remove([fileName]);
    const msg = esPatron
      ? `Ningún producto sin foto coincide con "${sku}"`
      : `No existe un producto con SKU "${sku}"`;
    return NextResponse.json({ error: msg }, { status: 404 });
  }

  return NextResponse.json({ ok: true, sku, url: urlData.publicUrl, actualizados: actualizados.length, generica: esPatron });
}
