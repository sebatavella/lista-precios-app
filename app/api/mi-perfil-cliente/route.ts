import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const [{ data: cliente }, { data: prof }] = await Promise.all([
    admin.from('clientes').select('distribuidor_id, es_admin_cliente').eq('id', user.id).maybeSingle(),
    admin.from('profiles').select('rol').eq('id', user.id).maybeSingle(),
  ]);
  if (!cliente) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

  // De quién es la marca que se muestra:
  // distribuidor -> la suya; cliente -> la de su distribuidor; vendedor -> la del distribuidor para el que trabaja
  let marcaId: string | null = null;
  let adminEmpresa = false;
  let esBackoffice = false;
  let esVendedorHydrom = false;
  let vendedoresHydrom: { id: string; nombre: string }[] = [];
  if (prof?.rol === 'distribuidor') marcaId = user.id;
  else if (prof?.rol === 'vendedor') {
    const { data: v } = await admin.from('vendedores').select('distribuidor_id, admin_empresa, activo, ve_todos_clientes').eq('perfil_id', user.id).maybeSingle();
    marcaId = v?.distribuidor_id ?? null;
    adminEmpresa = !!v && v.activo !== false && v.admin_empresa === true && !!v.distribuidor_id;
    esBackoffice = !!v && v.activo !== false && !v.distribuidor_id && v.ve_todos_clientes === true;
    esVendedorHydrom = !!v && v.activo !== false && !v.distribuidor_id;
    if (esBackoffice) {
      const { data: vs } = await admin.from('vendedores').select('id, nombre').is('distribuidor_id', null).eq('activo', true).order('nombre');
      vendedoresHydrom = vs ?? [];
    }
  } else marcaId = cliente.distribuidor_id ?? null;

  let logoUrl: string | null = null;
  let colorPrimario: string | null = null;
  if (marcaId) {
    const { data: dist } = await admin.from('clientes').select('logo_url, color_primario').eq('id', marcaId).maybeSingle();
    logoUrl = dist?.logo_url ?? null;
    colorPrimario = /^#[0-9a-fA-F]{6}$/.test(dist?.color_primario ?? '') ? dist!.color_primario : null;
  }

  const { data: config } = await admin.from('config').select('value').eq('key', 'lista_version').single();
  const version = config?.value?.replace(/"/g, '') || 'Actual';

  return NextResponse.json({
    esAdminCliente: cliente.es_admin_cliente,
    adminEmpresa,
    esBackoffice,
    esVendedorHydrom,
    vendedoresHydrom,
    logoUrl,
    colorPrimario,
    version
  });
}
