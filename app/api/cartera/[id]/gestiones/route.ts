import { NextResponse } from 'next/server';
import { getActor } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { cuentaVisible } from '@/lib/cartera';
import { saludCartera } from '@/lib/salud';

// Historial de gestiones y seguimientos de una ficha de la cartera.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const cuenta = await cuentaVisible(actor, id);
  if (!cuenta) return NextResponse.json({ error: 'Ficha no encontrada' }, { status: 404 });

  const admin = createAdminClient();
  const [{ data: visitas }, { data: acciones }, { data: vend }, { data: contactos }, { data: documentos }] = await Promise.all([
    admin.from('visitas').select('*, vendedores(nombre), cuenta_contactos(nombre, cargo)').eq('cuenta_id', id)
      .order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(300),
    admin.from('acciones').select('*, vendedores(nombre)').eq('cuenta_id', id)
      .order('created_at', { ascending: false }).limit(300),
    cuenta.vendedor_id ? admin.from('vendedores').select('nombre').eq('id', cuenta.vendedor_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from('cuenta_contactos').select('id, nombre, cargo, telefono, email, notas').eq('cuenta_id', id).eq('activo', true).order('nombre'),
    admin.from('pedidos').select('id, numero, tipo_documento, estado, moneda, total, created_at, resultado, motivo_resultado')
      .eq('cuenta_id', id).order('created_at', { ascending: false }).limit(50),
  ]);
  const salud = (await saludCartera()).get(id) ?? null;
  const uno = (r: any) => Array.isArray(r) ? r[0] : r;
  const plano = (x: any) => ({ ...x, vendedor_nombre: uno(x.vendedores)?.nombre ?? null, vendedores: undefined,
    contacto: uno(x.cuenta_contactos) ?? null, cuenta_contactos: undefined });
  return NextResponse.json({
    cuenta: { ...cuenta, vendedor_nombre: (vend as any)?.nombre ?? null, salud },
    visitas: (visitas ?? []).map(plano),
    acciones: (acciones ?? []).map(plano),
    contactos: contactos ?? [],
    documentos: documentos ?? [],
  });
}
