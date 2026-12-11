import { createAdminClient } from '@/lib/supabase/admin';

// Registra una búsqueda (best-effort: nunca rompe la página si falla)
export async function registrarBusqueda(usuarioId: string | null | undefined, termino: string, origen: 'lista' | 'aplicaciones', resultados: number) {
  try {
    const t = termino.trim().slice(0, 120);
    if (!t) return;
    await createAdminClient().from('busquedas_log').insert({ usuario_id: usuarioId ?? null, termino: t, origen, resultados });
  } catch {}
}
