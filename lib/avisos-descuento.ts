import { createAdminClient } from '@/lib/supabase/admin';

export type Aviso = {
  grupo: string; origen: string; unidades: number; siguiente: number;
  faltan: number; dto_siguiente: number; dto_actual: number;
};

// Avisos "sumá N más y llevás X%" para un pedido o cotización guardado.
// Se calculan con los grupos de descuento del CLIENTE del documento (no los de quien lo mira).
export async function avisosDePedido(
  clienteId: string,
  items: { producto_id: string; cantidad: number | string }[],
): Promise<Aviso[]> {
  if (!clienteId || !items?.length) return [];
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('sugerir_descuentos', {
    p_cliente_id: clienteId,
    p_items: items.map(i => ({ producto_id: i.producto_id, cantidad: Number(i.cantidad) })),
  });
  if (error || !Array.isArray(data)) return [];
  return data as Aviso[];
}
