import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validarImagen } from '@/lib/archivos';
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
  const nombreArchivo = file.name;
  const sku = nombreArchivo.replace(/\.[^.]+$/, '').trim();
  if (!sku) return NextResponse.json({ error: 'El archivo no tiene nombre' }, { status: 400 });

  // Generar un nombre único para el archivo en Storage
  const fileName = `${Date.now()}-${sku.replace(/[^\w.-]/g, '_')}.${v.ext}`;

  // 1. Subir a Supabase Storage
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: v.tipo });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  // 2. Obtener URL pública
  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  // 3. Actualizar el producto en la base de datos
  const { data: actualizados, error: dbError } = await admin
    .from('productos')
    .update({ imagen_url: urlData.publicUrl })
    .eq('sku', sku)
    .select('id');

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
  if (!actualizados || actualizados.length === 0) {
    await admin.storage.from('productos').remove([fileName]);
    return NextResponse.json({ error: `No existe un producto con SKU "${sku}"` }, { status: 404 });
  }

  return NextResponse.json({ ok: true, sku, url: urlData.publicUrl });
}