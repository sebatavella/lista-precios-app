import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { vendedoresDeCartera } from '@/lib/cartera';
import { TIPOS_EVENTUAL } from '@/lib/tiposEventual';
import { saludCartera } from '@/lib/salud';

// Cartera de clientes (fichas). GET: las que el usuario puede ver (staff: todas; vendedor de Hydrom:
// las suyas, o todas si ve todos los clientes). POST: alta o edición, solo admin y supervisor.

export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const alcance = await vendedoresDeCartera(actor);
  if (alcance !== null && alcance.length === 0) return NextResponse.json({ cuentas: [] });

  const admin = createAdminClient();
  let q = admin.from('cuentas').select('*, vendedores(nombre)').order('nombre');
  if (!esStaff(actor)) q = q.eq('activo', true);
  if (alcance !== null) q = q.in('vendedor_id', alcance);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Usuarios de la lista vinculados a cada ficha
  const ids = (data ?? []).map(c => c.id);
  const usuarios: Record<string, Array<{ id: string; email: string; nombre: string | null; activo: boolean }>> = {};
  if (ids.length > 0) {
    const { data: us } = await admin.from('clientes')
      .select('id, email, activo, cuenta_id, profiles(nombre)').in('cuenta_id', ids);
    for (const u of (us ?? []) as any[]) {
      const nombre = (Array.isArray(u.profiles) ? u.profiles[0] : u.profiles)?.nombre ?? null;
      (usuarios[u.cuenta_id] ??= []).push({ id: u.id, email: u.email, nombre, activo: u.activo === true });
    }
  }

  // Resumen de Bejerman (Hydrom + Prueba) por ficha: lo carga lista_bejerman.py cada hora
  const bej: Record<string, { neto_12m: number; neto_anio: number; np_pendiente: number; ultima_fc: string | null }> = {};
  if (ids.length > 0) {
    const { data: bc } = await admin.from('bej_clientes')
      .select('cuenta_id, neto_12m, neto_anio, np_pendiente, ultima_fc').in('cuenta_id', ids);
    for (const b of (bc ?? []) as any[]) {
      const t = (bej[b.cuenta_id] ??= { neto_12m: 0, neto_anio: 0, np_pendiente: 0, ultima_fc: null });
      t.neto_12m += Number(b.neto_12m ?? 0);
      t.neto_anio += Number(b.neto_anio ?? 0);
      t.np_pendiente += Number(b.np_pendiente ?? 0);
      if (b.ultima_fc && (!t.ultima_fc || b.ultima_fc > t.ultima_fc)) t.ultima_fc = b.ultima_fc;
    }
  }
  const ultimas: Record<string, { ultima_gestion: string | null; ultima_visita: string | null }> = {};
  if (ids.length > 0) {
    const { data: ug } = await admin.from('cuentas_ultima_gestion').select('cuenta_id, ultima_gestion, ultima_visita').in('cuenta_id', ids);
    for (const u of (ug ?? []) as any[]) ultimas[u.cuenta_id] = { ultima_gestion: u.ultima_gestion, ultima_visita: u.ultima_visita };
  }
  const salud = await saludCartera();
  const { data: sync } = await admin.from('bej_sync').select('generado').eq('id', 1).maybeSingle();

  const cuentas = (data ?? []).map((c: any) => ({
    ...c,
    vendedor_nombre: (Array.isArray(c.vendedores) ? c.vendedores[0] : c.vendedores)?.nombre ?? null,
    vendedores: undefined,
    usuarios: usuarios[c.id] ?? [],
    bejerman: bej[c.id] ?? null,
    ultima_gestion: ultimas[c.id]?.ultima_gestion ?? null,
    ultima_visita: ultimas[c.id]?.ultima_visita ?? null,
    salud: salud.get(c.id) ?? null,
  }));
  return NextResponse.json({ cuentas, bejermanActualizado: sync?.generado ?? null });
}

const CAMPOS_TEXTO = ['nombre', 'razon_social', 'codigo_bejerman', 'codigo_prueba', 'cuit', 'direccion', 'localidad', 'provincia',
  'zona', 'telefono', 'email', 'contacto', 'segmento', 'observaciones'] as const;

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  if (!esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const body = await req.json();
  const fila: Record<string, any> = {};
  for (const k of CAMPOS_TEXTO) {
    const v = String(body[k] ?? '').trim().slice(0, k === 'observaciones' ? 2000 : 200);
    fila[k] = v || null;
  }
  if (!fila.nombre) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
  if (fila.codigo_bejerman) fila.codigo_bejerman = String(fila.codigo_bejerman).toUpperCase();
  if (fila.codigo_prueba) fila.codigo_prueba = String(fila.codigo_prueba).toUpperCase();

  const admin = createAdminClient();
  fila.vendedor_id = null;
  if (body.vendedor_id) {
    const { data: v } = await admin.from('vendedores').select('id').eq('id', body.vendedor_id).is('distribuidor_id', null).maybeSingle();
    if (!v) return NextResponse.json({ error: 'Vendedor inválido' }, { status: 400 });
    fila.vendedor_id = v.id;
  }

  // Tipo de cliente y descuento para cotizar sin usuario: los mismos que un eventual de Hydrom
  fila.tipo_eventual = null;
  fila.descuento_pct = null;
  if (body.tipo_eventual) {
    const tipo = TIPOS_EVENTUAL.find(t => t.id === body.tipo_eventual);
    const pct = Number(body.descuento_pct);
    if (!tipo || !(tipo.pcts as readonly number[]).includes(pct))
      return NextResponse.json({ error: 'Elegí el tipo de cliente y uno de sus descuentos' }, { status: 400 });
    fila.tipo_eventual = tipo.id;
    fila.descuento_pct = pct;
  }
  fila.categoria_manual = ['A', 'B', 'C'].includes(body.categoria_manual) ? body.categoria_manual : null;
  fila.activo = body.activo !== false;
  fila.updated_at = new Date().toISOString();

  const { data, error } = body.id
    ? await admin.from('cuentas').update(fila).eq('id', body.id).select('id').single()
    : await admin.from('cuentas').insert(fila).select('id').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
