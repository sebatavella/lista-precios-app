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
  
  const v = validarImagen(file);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  // Generamos un nombre único para evitar colisiones
  const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${v.ext}`;

  const { data, error } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: v.tipo });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);
  
  return NextResponse.json({ url: urlData.publicUrl });
}