import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getActor, esStaff } from '@/lib/authz';
import { validarImagen } from '@/lib/archivos';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const formData = await req.formData();
  const file = formData.get('file') as File;
  const categoriaId = formData.get('categoria_id') as string;

  if (!categoriaId) return NextResponse.json({ error: 'Faltan datos' }, { status: 400 });
  const v = validarImagen(file);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  const fileName = `categorias/${categoriaId.replace(/[^\w-]/g, '')}-${Date.now()}.${v.ext}`;

  // Subir a Supabase Storage (bucket 'productos')
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: v.tipo });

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