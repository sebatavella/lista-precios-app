import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esAdmin } from '@/lib/authz';

type Escalon = { id?: string; origen: string; cantidad_minima: number; descuento_pct: number };

async function validar() {
  const actor = await getActor();
  if (!actor) return { error: NextResponse.json({ error: 'No autenticado' }, { status: 401 }) };
  if (!esAdmin(actor)) return { error: NextResponse.json({ error: 'Sin permiso' }, { status: 403 }) };
  return { actor };
}

// Crea o actualiza un grupo completo: nombre, categorías y escalones.
// Los escalones que ya existen (con id) se actualizan y conservan los clientes que los tienen;
// los nuevos se asignan a los clientes que ya tenían el grupo; los que faltan se borran.
export async function POST(req: Request) {
  const v = await validar(); if (v.error) return v.error;
  const body = await req.json().catch(() => null);
  const nombre = String(body?.nombre ?? '').trim();
  const categorias: string[] = Array.isArray(body?.categorias) ? body.categorias : [];
  const escalones: Escalon[] = Array.isArray(body?.escalones) ? body.escalones : [];
  if (!nombre) return NextResponse.json({ error: 'Falta el nombre del grupo' }, { status: 400 });
  if (!categorias.length) return NextResponse.json({ error: 'Elegí al menos una categoría' }, { status: 400 });
  if (!escalones.length) return NextResponse.json({ error: 'Cargá al menos un escalón' }, { status: 400 });
  for (const e of escalones) {
    if (!['Nacional', 'Importado', 'Indistinto'].includes(e.origen)) return NextResponse.json({ error: 'Origen inválido' }, { status: 400 });
    if (!(Number(e.cantidad_minima) > 0)) return NextResponse.json({ error: 'La cantidad mínima debe ser mayor que 0' }, { status: 400 });
    const d = Number(e.descuento_pct);
    if (!(d >= 0 && d <= 100)) return NextResponse.json({ error: 'El descuento debe estar entre 0 y 100' }, { status: 400 });
  }

  const admin = createAdminClient();
  let grupoId: string | undefined = body?.id;

  if (grupoId) {
    const { error } = await admin.from('grupos_descuento').update({ nombre, activo: body?.activo !== false }).eq('id', grupoId);
    if (error) return NextResponse.json({ error: error.code === '23505' ? 'Ya hay un grupo con ese nombre' : error.message }, { status: 500 });
  } else {
    const { data, error } = await admin.from('grupos_descuento').insert({ nombre }).select('id').single();
    if (error) return NextResponse.json({ error: error.code === '23505' ? 'Ya hay un grupo con ese nombre' : error.message }, { status: 500 });
    grupoId = data.id;
  }

  // Categorías: se reemplaza el conjunto
  await admin.from('grupo_categorias').delete().eq('grupo_id', grupoId!);
  const { error: eCat } = await admin.from('grupo_categorias').insert(categorias.map(c => ({ grupo_id: grupoId, categoria_id: c })));
  if (eCat) return NextResponse.json({ error: eCat.message }, { status: 500 });

  // Escalones
  const { data: existentes } = await admin.from('reglas_descuento').select('id').eq('grupo_id', grupoId!);
  const idsExistentes = (existentes ?? []).map((r: any) => r.id as string);
  const idsEnviados = escalones.filter(e => e.id).map(e => e.id as string);

  // clientes que ya tienen el grupo (algún escalón asignado), para dar los escalones nuevos
  let clientesDelGrupo: string[] = [];
  if (idsExistentes.length) {
    const { data: cr } = await admin.from('cliente_reglas').select('cliente_id').in('regla_id', idsExistentes);
    clientesDelGrupo = Array.from(new Set((cr ?? []).map((x: any) => x.cliente_id as string)));
  }

  const aBorrar = idsExistentes.filter(id => !idsEnviados.includes(id));
  if (aBorrar.length) {
    await admin.from('cliente_reglas').delete().in('regla_id', aBorrar);
    const { error } = await admin.from('reglas_descuento').delete().in('id', aBorrar);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  for (const e of escalones) {
    const fila = {
      nombre: `${nombre} · ${e.origen} ${e.cantidad_minima}+`,
      grupo_id: grupoId, origen: e.origen,
      cantidad_minima: Number(e.cantidad_minima), descuento_pct: Number(e.descuento_pct), activo: true,
    };
    if (e.id && idsExistentes.includes(e.id)) {
      const { error } = await admin.from('reglas_descuento').update(fila).eq('id', e.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
      const { data, error } = await admin.from('reglas_descuento').insert(fila).select('id').single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (clientesDelGrupo.length) {
        await admin.from('cliente_reglas').insert(clientesDelGrupo.map(c => ({ cliente_id: c, regla_id: data.id })));
      }
    }
  }
  return NextResponse.json({ ok: true, id: grupoId });
}

// Borra un grupo con sus escalones y las asignaciones a clientes
export async function DELETE(req: Request) {
  const v = await validar(); if (v.error) return v.error;
  const { id } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: 'Falta el grupo' }, { status: 400 });
  const admin = createAdminClient();
  const { data: reglas } = await admin.from('reglas_descuento').select('id').eq('grupo_id', id);
  const ids = (reglas ?? []).map((r: any) => r.id as string);
  if (ids.length) {
    await admin.from('cliente_reglas').delete().in('regla_id', ids);
    await admin.from('reglas_descuento').delete().in('id', ids);
  }
  const { error } = await admin.from('grupos_descuento').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
