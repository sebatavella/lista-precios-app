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
  if (!prof || !['admin', 'supervisor', 'ingenieria'].includes(prof.rol)) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const formData = await req.formData();
  const file = formData.get('file') as File;
  const nombre = formData.get('nombre') as string;
  const descripcion = formData.get('descripcion') as string;
  const categoria_id = formData.get('categoria_id') as string;

  if (!file || !nombre) {
    return NextResponse.json({ error: 'Faltan datos' }, { status: 400 });
  }

  // Generar nombre único para el archivo
  const fileName = `${Date.now()}-${nombre.toLowerCase().replace(/\s+/g, '-')}.pdf`;

  // Subir a Supabase Storage
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('catalogos-tecnicos')
    .upload(fileName, file, { contentType: 'application/pdf' });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  // Obtener URL pública
  const { data: urlData } = admin.storage.from('catalogos-tecnicos').getPublicUrl(fileName);

  // Guardar en la base de datos
  const { error: dbError } = await admin.from('catalogos_tecnicos').insert({
    nombre,
    descripcion,
    archivo_url: urlData.publicUrl,
    categoria_id: categoria_id || null,
    activo: true
  });

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });

  return NextResponse.json({ ok: true, url: urlData.publicUrl });
}