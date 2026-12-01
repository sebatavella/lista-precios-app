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
  if (actor.rol !== 'distribuidor' && !esStaff(actor))
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const user = actor.user;

  const formData = await req.formData();
  const file = formData.get('file') as File;
  const color = formData.get('color') as string;

  const v = validarImagen(file, 3);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  // Solo colores hexadecimales (#rrggbb); si no, se ignora
  const colorOk = /^#[0-9a-fA-F]{6}$/.test(color ?? '') ? color : null;

  const fileName = `logos/${user.id}-${Date.now()}.${v.ext}`;

  // Subir a Supabase Storage (bucket 'productos' o crear uno nuevo 'logos')
  const { data: uploadData, error: uploadError } = await admin.storage
    .from('productos')
    .upload(fileName, file, { contentType: v.tipo });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  // Actualizar el cliente (distribuidor) con su logo y color
  const { error: dbError } = await admin
    .from('clientes')
    .update(colorOk ? { logo_url: urlData.publicUrl, color_primario: colorOk } : { logo_url: urlData.publicUrl })
    .eq('id', user.id);

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });

  return NextResponse.json({ ok: true, url: urlData.publicUrl });
}