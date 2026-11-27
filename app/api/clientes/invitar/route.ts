import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { invitarClienteSchema } from '@/lib/schemas';

export async function POST(req: Request) {
  const supabase = createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { data: prof } = await admin.from('profiles').select('rol').eq('id', user.id).single();
  const { data: clienteActual } = await admin.from('clientes').select('empresa_id, es_admin_cliente, descuento_pct, vendedor_id').eq('id', user.id).single();

  const puedeInvitar = 
    (prof && ['admin', 'supervisor', 'distribuidor'].includes(prof.rol)) ||
    (clienteActual && clienteActual.es_admin_cliente === true);

  if (!puedeInvitar) return NextResponse.json({ error: 'Sin permiso para invitar' }, { status: 403 });

  let data;
  try {
    data = invitarClienteSchema.parse(await req.json());
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }

  const esStaff = !!prof && ['admin', 'supervisor'].includes(prof.rol);
  if (!esStaff) {
    // Solo admin/supervisor pueden crear distribuidores
    data.rol = 'cliente';
    if (prof?.rol !== 'distribuidor') {
      // Admin de empresa: el usuario nuevo hereda descuento y vendedor de quien invita
      data.descuento_pct = clienteActual?.descuento_pct ?? 0;
      data.vendedor_id = clienteActual?.vendedor_id ?? null;
    }
  }

  // Determinar el rol y la empresa
  let distribuidorId = data.distribuidor_id;
  let empresaId = null;
  let esAdminCliente = false;

  if (prof?.rol === 'distribuidor') {
    distribuidorId = user.id;
  } else if (clienteActual?.es_admin_cliente) {
    empresaId = clienteActual.empresa_id;
    distribuidorId = null;
    esAdminCliente = false;
  } else if (data.rol === 'distribuidor') {
    esAdminCliente = true; 
  }

  // CREAR USUARIO DIRECTO CON CONTRASEÑA TEMPORAL
  const passwordTemporal = 'Hydrom' + Math.floor(1000 + Math.random() * 9000);
  
  const { data: newUser, error: errCreate } = await admin.auth.admin.createUser({
    email: data.email,
    password: passwordTemporal,
    email_confirm: true,
  });

  if (errCreate) return NextResponse.json({ error: errCreate.message }, { status: 400 });
  const userId = newUser.user.id;

  await admin.from('profiles').upsert({ id: userId, rol: data.rol, nombre: data.nombre });

  const { error: errCli } = await admin.from('clientes').insert({
    id: userId,
    email: data.email,
    descuento_pct: data.descuento_pct,
    vendedor_id: data.vendedor_id || null,
    distribuidor_id: distribuidorId || null,
    empresa_id: empresaId || userId,
    es_admin_cliente: esAdminCliente || (data.rol === 'cliente' && !empresaId),
    activo: true
  });
  if (errCli) return NextResponse.json({ error: errCli.message }, { status: 500 });

  return NextResponse.json({ 
    ok: true, 
    userId, 
    passwordTemporal,
    mensaje: `Usuario creado. La contraseña temporal es: ${passwordTemporal}. Compartila con el cliente.`
  });
}
