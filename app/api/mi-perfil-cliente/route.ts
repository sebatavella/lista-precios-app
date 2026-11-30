import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const supabase = await createClient();
  const admin = createAdminClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { data: cliente } = await admin.from('clientes').select('distribuidor_id, es_admin_cliente').eq('id', user.id).single();
  if (!cliente) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

  let logoUrl = null;
  if (cliente.distribuidor_id) {
    const { data: dist } = await admin.from('clientes').select('logo_url').eq('id', cliente.distribuidor_id).single();
    if (dist) logoUrl = dist.logo_url;
  }

  // NUEVO: traemos la versión
  const { data: config } = await admin.from('config').select('value').eq('key', 'lista_version').single();
  const version = config?.value?.replace(/"/g, '') || 'Actual';

  return NextResponse.json({
    esAdminCliente: cliente.es_admin_cliente,
    logoUrl,
    version // <-- NUEVO
  });
}