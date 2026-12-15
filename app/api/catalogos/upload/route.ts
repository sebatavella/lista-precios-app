import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Subida de catálogos PDF en dos pasos para evitar el límite de ~4,5 MB de Vercel:
// 1) accion 'firmar': devuelve una URL firmada y el navegador sube el PDF directo a Storage.
// 2) accion 'registrar': guarda el catálogo en la base una vez subido el archivo.
export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  if (!prof || !['admin', 'supervisor', 'ingenieria'].includes(prof.rol)) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const nombre = String(body?.nombre ?? '').trim();
  if (!nombre) return NextResponse.json({ error: 'Faltan datos' }, { status: 400 });

  if (body.accion === 'firmar') {
    const slug = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'catalogo';
    const path = `${Date.now()}-${slug}.pdf`;
    const { data, error } = await admin.storage.from('catalogos-tecnicos').createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: error?.message ?? 'No se pudo preparar la subida' }, { status: 500 });
    return NextResponse.json({ ok: true, path, token: data.token });
  }

  if (body.accion === 'registrar') {
    const path = String(body.path ?? '');
    if (!/^[0-9]+-[a-z0-9-]+\.pdf$/.test(path)) return NextResponse.json({ error: 'Archivo inválido' }, { status: 400 });
    const { data: urlData } = admin.storage.from('catalogos-tecnicos').getPublicUrl(path);
    const { error: dbError } = await admin.from('catalogos_tecnicos').insert({
      nombre,
      descripcion: body.descripcion ? String(body.descripcion) : null,
      archivo_url: urlData.publicUrl,
      categoria_id: body.categoria_id || null,
      activo: true
    });
    if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
    return NextResponse.json({ ok: true, url: urlData.publicUrl });
  }

  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
}
