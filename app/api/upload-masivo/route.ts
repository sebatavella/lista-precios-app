import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  // Verificar que sea admin
  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  if (!prof || !['admin', 'supervisor'].includes(prof.rol)) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const formData = await req.formData();
  const file = formData.get('file') as File;

  if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 });

  // El nombre del archivo (sin extensión) será el SKU
  const nombreArchivo = file.name;
  const sku = nombreArchivo.split('.')[0]; // Ej: "7.202.512.022"
  
  // Generar un nombre único para el archivo en Storage
  const ext = nombreArchivo.split('.').pop();
  const fileName = `${Date.now()}-${sku}.${ext}`;

  // 1. Subir a Supabase Storage
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: file.type });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  // 2. Obtener URL pública
  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  // 3. Actualizar el producto en la base de datos
  const { error: dbError } = await admin
    .from('productos')
    .update({ imagen_url: urlData.publicUrl })
    .eq('sku', sku);

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });

  return NextResponse.json({ ok: true, sku, url: urlData.publicUrl });
}