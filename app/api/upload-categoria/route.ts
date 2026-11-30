import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get('file') as File;
  const categoriaId = formData.get('categoria_id') as string;

  if (!file || !categoriaId) return NextResponse.json({ error: 'Faltan datos' }, { status: 400 });

  const fileName = `categorias/${categoriaId}-${Date.now()}.${file.name.split('.').pop()}`;

  // Subir a Supabase Storage (bucket 'productos')
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: file.type });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  // Actualizar la categoría con la URL de la imagen
  const { error: dbError } = await admin
    .from('categorias')
    .update({ imagen_url: urlData.publicUrl })
    .eq('id', categoriaId);

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });

  return NextResponse.json({ ok: true, url: urlData.publicUrl });
}