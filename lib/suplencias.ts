// Suplencias por licencia de vendedores de Hydrom.
import type { SupabaseClient } from '@supabase/supabase-js';

export function hoyArgentina(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
}

type Ficha = { suplente_id: string | null; suplente_desde: string | null; suplente_hasta: string | null };

export function suplenciaVigente(f: Ficha | null | undefined, hoy = hoyArgentina()): boolean {
  if (!f || !f.suplente_id || !f.suplente_hasta) return false;
  if (f.suplente_desde && hoy < f.suplente_desde) return false;
  return hoy <= f.suplente_hasta;
}

// Celular al que van los avisos de pedidos de un vendedor: el suyo, o el de su suplente si está de licencia.
export async function telefonoVendedorEfectivo(admin: SupabaseClient, vendedorId: string | null | undefined): Promise<string | null> {
  if (!vendedorId) return null;
  const { data: v } = await admin.from('vendedores')
    .select('telefono_whatsapp, suplente_id, suplente_desde, suplente_hasta').eq('id', vendedorId).maybeSingle();
  if (!v) return null;
  if (suplenciaVigente(v)) {
    const { data: s } = await admin.from('vendedores').select('telefono_whatsapp, activo').eq('id', v.suplente_id!).maybeSingle();
    if (s?.activo && s.telefono_whatsapp) return s.telefono_whatsapp;
  }
  return v.telefono_whatsapp ?? null;
}

// Fichas de vendedores que cubre este suplente hoy (además de la suya).
export async function fichasCubiertas(admin: SupabaseClient, fichaId: string): Promise<string[]> {
  const { data } = await admin.from('vendedores')
    .select('id, suplente_id, suplente_desde, suplente_hasta').eq('suplente_id', fichaId);
  const hoy = hoyArgentina();
  return (data ?? []).filter(v => suplenciaVigente(v, hoy)).map(v => v.id as string);
}
