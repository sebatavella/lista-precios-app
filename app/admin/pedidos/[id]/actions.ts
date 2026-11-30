'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaff } from '@/lib/authz';
import { revalidatePath } from 'next/cache';

export async function actualizarEstadoPedido(pedidoId: string, nuevoEstado: string) {
  const user = await requireStaff();
  const admin = createAdminClient();

  await admin.from('pedidos').update({
    estado: nuevoEstado,
    confirmado_por: user.id,
    confirmado_at: new Date().toISOString()
  }).eq('id', pedidoId);
  
  revalidatePath(`/admin/pedidos/${pedidoId}`);
  revalidatePath(`/admin/pedidos`);
}