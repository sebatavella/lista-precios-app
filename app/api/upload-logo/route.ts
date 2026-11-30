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
  const color = formData.get('color') as string;

  if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 });

  const fileName = `logos/${user.id}-${Date.now()}.${file.name.split('.').pop()}`;

  // Subir a Supabase Storage (bucket 'productos' o crear uno nuevo 'logos')
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: file.type });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  // Actualizar el cliente (distribuidor) con su logo y color
  const { error: dbError } = await admin
    .from('clientes')
    .update({ logo_url: urlData.publicUrl, color_primario: color })
    .eq('id', user.id);

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });

  return NextResponse.json({ ok: true, url: urlData.publicUrl });
}