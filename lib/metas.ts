import { createAdminClient } from '@/lib/supabase/admin';
import { METAS_INICIALES, type Metas } from '@/lib/gestiones';

// Metas de los indicadores de vendedores (config 'metas_crm'); lo que falte sale de METAS_INICIALES.
export async function leerMetas(): Promise<Metas> {
  const { data } = await createAdminClient().from('config').select('value').eq('key', 'metas_crm').maybeSingle();
  let v: any = data?.value ?? null;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  return { ...METAS_INICIALES, ...(v && typeof v === 'object' ? v : {}) };
}
