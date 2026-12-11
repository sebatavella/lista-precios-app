import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { validarImagen } from '@/lib/archivos';
import { createAdminClient } from '@/lib/supabase/admin';

// GET: marcas de la guía con su logo (staff). POST: sube el logo de una marca (staff).
export async function GET() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const admin = createAdminClient();
  const [{ data: ap }, { data: lg }] = await Promise.all([
    admin.from('aplicaciones').select('marca'),
    admin.from('aplicaciones_marcas').select('marca, logo_url'),
  ]);
  const logos = new Map((lg ?? []).map(l => [l.marca, l.logo_url]));
  const marcas = Array.from(new Set((ap ?? []).map(a => a.marca))).sort((a, b) => a.localeCompare(b, 'es'));
  return NextResponse.json({ marcas: marcas.map(m => ({ marca: m, logo_url: logos.get(m) ?? null })) });
}

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const fd = await req.formData();
  const file = fd.get('file') as File;
  const marca = String(fd.get('marca') ?? '').trim();
  if (!marca) return NextResponse.json({ error: 'Falta la marca' }, { status: 400 });
  const v = validarImagen(file, 2);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  const admin = createAdminClient();
  const { data: existe } = await admin.from('aplicaciones').select('id').eq('marca', marca).limit(1);
  if (!existe?.length) return NextResponse.json({ error: 'Esa marca no está en la guía' }, { status: 400 });

  const nombre = `marcas/${marca.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}.${v.ext}`;
  const { error: upErr } = await admin.storage.from('productos').upload(nombre, file, { contentType: v.tipo });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
  const { data: urlData } = admin.storage.from('productos').getPublicUrl(nombre);

  const { error } = await admin.from('aplicaciones_marcas')
    .upsert({ marca, logo_url: urlData.publicUrl, actualizado_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, url: urlData.publicUrl });
}

export async function DELETE(req: Request) {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { marca } = await req.json().catch(() => ({}));
  if (!marca) return NextResponse.json({ error: 'Falta la marca' }, { status: 400 });
  const { error } = await createAdminClient().from('aplicaciones_marcas').delete().eq('marca', marca);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
