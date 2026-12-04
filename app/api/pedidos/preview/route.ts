import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });

  const { items } = await req.json();
  if (!Array.isArray(items) || items.length === 0)
    return NextResponse.json({ error: 'Sin items' }, { status: 400 });

  // Separar por moneda: el cliente puede tener ambos carritos.
  // Para el preview devolvemos los dos cálculos.
  const { data: productos } = await supabase
    .from('productos')
    .select('id, moneda')
    .in('id', items.map((i: any) => i.producto_id));

  const porMoneda: Record<'ARS' | 'USD', any[]> = { ARS: [], USD: [] };
  for (const it of items) {
    const p = productos?.find(x => x.id === it.producto_id);
    if (p) porMoneda[p.moneda as 'ARS' | 'USD'].push(it);
  }

  const resultados: any = {};
  const sugerencias: any = {};
  for (const m of ['ARS', 'USD'] as const) {
    if (porMoneda[m].length === 0) continue;
    const { data, error } = await supabase.rpc('calcular_pedido', {
      p_cliente_id: user.id,
      p_items: porMoneda[m]
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    resultados[m] = data;

    // Avisos de "sumá N más y llevás X% de descuento" (si falla, el carrito sigue sin avisos)
    const { data: sug } = await supabase.rpc('sugerir_descuentos', { p_cliente_id: user.id, p_items: porMoneda[m] });
    sugerencias[m] = Array.isArray(sug) ? sug : [];
  }

  return NextResponse.json({ calculos: resultados, sugerencias });
}