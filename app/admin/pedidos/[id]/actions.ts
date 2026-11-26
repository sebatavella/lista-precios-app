'use server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function actualizarEstadoPedido(pedidoId: string, nuevoEstado: string) {
  const supabase = createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  await admin.from('pedidos').update({
    estado: nuevoEstado,
    confirmado_por: user?.id,
    confirmado_at: new Date().toISOString()
  }).eq('id', pedidoId);
  
  revalidatePath(`/admin/pedidos/${pedidoId}`);
  revalidatePath(`/admin/pedidos`);
}