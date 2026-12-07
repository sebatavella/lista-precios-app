import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getActor, esStaff } from '@/lib/authz';
import { validarImagen } from '@/lib/archivos';
import { createAdminClient } from '@/lib/supabase/admin';
import { buscarCategoria, nombresDeArchivo } from '@/lib/categoriasFotos';

async function autorizar() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  return null;
}

// Lista de categorías con el nombre de archivo a usar y si ya tienen foto.
export async function GET() {
  const no = await autorizar(); if (no) return no;
  const admin = createAdminClient();
  const { data } = await admin.from('categorias').select('id, nombre, parent_id, imagen_url, orden').order('orden').order('nombre');
  return NextResponse.json({ categorias: nombresDeArchivo(data ?? []) });
}

// El nombre del archivo (sin extensión) es el nombre de la categoría.
export async function POST(req: Request) {
  const no = await autorizar(); if (no) return no;
  const admin = createAdminClient();
  void (await createClient());

  const formData = await req.formData();
  const file = formData.get('file') as File;
  const v = validarImagen(file);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  const { data: cats } = await admin.from('categorias').select('id, nombre, parent_id');
  const r = buscarCategoria(cats ?? [], file.name);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 404 });

  const fileName = `categorias/${r.cat.id.replace(/[^\w-]/g, '')}-${Date.now()}.${v.ext}`;
  const { error: upErr } = await admin.storage.from('productos').upload(fileName, file, { contentType: v.tipo });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
  const { data: urlData } = admin.storage.from('productos').getPublicUrl(fileName);

  const { error: dbErr } = await admin.from('categorias').update({ imagen_url: urlData.publicUrl }).eq('id', r.cat.id);
  if (dbErr) {
    await admin.storage.from('productos').remove([fileName]);
    return NextResponse.json({ error: dbErr.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, categoria: r.cat.nombre, url: urlData.publicUrl });
}
