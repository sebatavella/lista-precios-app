import { getActor, distribuidorEfectivoId, alcanceVendedor } from '@/lib/authz';
import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { invitarClienteSchema } from '@/lib/schemas';
import { enviarAcceso } from '@/lib/acceso';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  const actorX = await getActor();
  const coAdminDist = actorX && prof?.rol === 'vendedor' ? await distribuidorEfectivoId(actorX) : null;
  // Vendedor de Hydrom (incluido el backoffice): invita clientes directos, sin descuento propio
  const alcX = actorX && prof?.rol === 'vendedor' ? await alcanceVendedor(actorX) : null;
  const hydromVend = !!alcX && alcX.distribuidorId === null;
  const actuaComoDist: string | null = prof?.rol === 'distribuidor' ? user.id : coAdminDist;
  const { data: clienteActual } = await admin.from('clientes').select('empresa_id, es_admin_cliente, descuento_pct, descuento2_pct, descuento3_pct, descuento_total_pct, vendedor_id').eq('id', actuaComoDist ?? user.id).single();

  const puedeInvitar = 
    (prof && ['admin', 'supervisor', 'distribuidor'].includes(prof.rol)) ||
    !!coAdminDist ||
    hydromVend ||
    (clienteActual && clienteActual.es_admin_cliente === true);

  if (!puedeInvitar) return NextResponse.json({ error: 'Sin permiso para invitar' }, { status: 403 });

  let data;
  try {
    data = invitarClienteSchema.parse(await req.json());
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }

  let herencia: { descuento2_pct: number; descuento3_pct: number } = { descuento2_pct: 0, descuento3_pct: 0 };
  const esStaff = !!prof && ['admin', 'supervisor'].includes(prof.rol);
  if (prof?.rol === 'supervisor') {
    // El supervisor no crea distribuidores ni define descuentos (eso lo hace el admin)
    if (data.rol === 'distribuidor')
      return NextResponse.json({ error: 'Solo un admin puede crear distribuidores' }, { status: 403 });
    data.descuento_pct = 0;
  }
  if (!esStaff) {
    // Solo admin/supervisor pueden crear distribuidores
    data.rol = 'cliente';
    if (hydromVend && alcX) {
      // El descuento lo define administración; el cliente queda asignado al vendedor
      // (quien ve todos los clientes puede elegir otro vendedor de Hydrom)
      data.descuento_pct = 0;
      let asignado = alcX.fichaId;
      if (alcX.veTodos && data.vendedor_id) {
        const { data: v } = await admin.from('vendedores').select('id').eq('id', data.vendedor_id).is('distribuidor_id', null).eq('activo', true).maybeSingle();
        if (!v) return NextResponse.json({ error: 'Ese vendedor no es de Hydrom' }, { status: 403 });
        asignado = v.id;
      }
      data.vendedor_id = asignado;
    } else if (actuaComoDist) {
      // Un distribuidor no puede dar un descuento mayor al suyo
      const tope = Number(clienteActual?.descuento_total_pct ?? clienteActual?.descuento_pct ?? 0);
      if (data.descuento_pct > tope) {
        return NextResponse.json(
          { error: `El descuento no puede superar el tuyo (${tope}%)` },
          { status: 400 }
        );
      }
    } else {
      // Admin de empresa: el usuario nuevo hereda descuento y vendedor de quien invita
      data.descuento_pct = clienteActual?.descuento_pct ?? 0;
      herencia = { descuento2_pct: clienteActual?.descuento2_pct ?? 0, descuento3_pct: clienteActual?.descuento3_pct ?? 0 };
      data.vendedor_id = clienteActual?.vendedor_id ?? null;
    }
  }

  // Determinar el rol y la empresa
  let distribuidorId = data.distribuidor_id;
  let empresaId = null;
  let esAdminCliente = false;

  if (actuaComoDist) {
    distribuidorId = actuaComoDist;
    if (data.vendedor_id) {
      // Solo puede asignar vendedores propios
      const { data: v } = await admin.from('vendedores').select('id')
        .eq('id', data.vendedor_id).eq('distribuidor_id', actuaComoDist).maybeSingle();
      if (!v) return NextResponse.json({ error: 'Ese vendedor no es tuyo' }, { status: 403 });
    } else {
      // Sin elección: hereda el vendedor asignado a este distribuidor (si tiene)
      data.vendedor_id = clienteActual?.vendedor_id ?? null;
    }
  } else if (hydromVend) {
    distribuidorId = null;
  } else if (clienteActual?.es_admin_cliente) {
    empresaId = clienteActual.empresa_id;
    distribuidorId = null;
    esAdminCliente = false;
  } else if (data.rol === 'distribuidor') {
    esAdminCliente = true; 
  }

  // Contraseña aleatoria que nadie ve: la persona elige la suya con el link del mail
  const passwordInterna = randomBytes(24).toString('base64url');

  const { data: newUser, error: errCreate } = await admin.auth.admin.createUser({
    email: data.email,
    password: passwordInterna,
    email_confirm: true,
  });

  if (errCreate) return NextResponse.json({ error: errCreate.message }, { status: 400 });
  const userId = newUser.user.id;

  const { error: errProf } = await admin.from('profiles').upsert({ id: userId, rol: data.rol, nombre: data.nombre });
  if (errProf) {
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json({ error: errProf.message }, { status: 500 });
  }

  const { error: errCli } = await admin.from('clientes').insert({
    id: userId,
    email: data.email,
    descuento_pct: data.descuento_pct,
    ...herencia,
    vendedor_id: data.vendedor_id || null,
    distribuidor_id: distribuidorId || null,
    empresa_id: empresaId || userId,
    es_admin_cliente: esAdminCliente || (data.rol === 'cliente' && !empresaId),
    activo: true
  });
  if (errCli) {
    // No dejar un usuario a medias (sin ficha de cliente)
    await admin.from('profiles').delete().eq('id', userId);
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json({ error: errCli.message }, { status: 500 });
  }

  // Mail con el link para que la persona elija su contraseña
  let mailEnviado = false;
  let linkAcceso: string | null = null;
  try {
    const r = await enviarAcceso(admin, data.email, data.nombre);
    mailEnviado = r.mailEnviado;
    if (!r.mailEnviado) linkAcceso = r.link; // para pasarlo a mano si el mail falló
  } catch (e) {
    console.error('No se pudo generar el link de acceso', e);
  }

  return NextResponse.json({ ok: true, userId, mailEnviado, linkAcceso });
}
