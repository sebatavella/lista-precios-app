import { createAdminClient } from '@/lib/supabase/admin';
import { alcanceVendedor, esStaff, type Actor } from '@/lib/authz';

// Cartera de clientes: fichas por empresa (con código Bejerman), con o sin usuario en la lista.
// La gestionan admin y supervisor; los vendedores de Hydrom cotizan y cargan pedidos a su nombre.

export type Cuenta = {
  id: string; nombre: string; razon_social: string | null; codigo_bejerman: string | null; cuit: string | null;
  direccion: string | null; localidad: string | null; provincia: string | null; zona: string | null;
  telefono: string | null; email: string | null; contacto: string | null; segmento: string | null;
  vendedor_id: string | null; tipo_eventual: string | null; descuento_pct: number | null;
  activo: boolean; observaciones: string | null; sgc_id: string | null;
};

// Vendedores cuya cartera ve el actor. null = toda la cartera (staff o vendedor de Hydrom que ve todos).
// [] = ninguna (no es staff ni vendedor de Hydrom).
export async function vendedoresDeCartera(actor: Actor): Promise<string[] | null> {
  if (esStaff(actor)) return null;
  const alc = await alcanceVendedor(actor);
  if (!alc || alc.distribuidorId !== null) return [];
  return alc.veTodos ? null : alc.fichasIds;
}

// Usuario de la lista vinculado a la ficha (activo). Si hay varios, el principal de la empresa.
export async function usuarioDeCuenta(cuentaId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin.from('clientes')
    .select('id, empresa_id, es_admin_cliente, created_at')
    .eq('cuenta_id', cuentaId).eq('activo', true)
    .order('created_at', { ascending: true });
  const lista = (data ?? []) as Array<{ id: string; empresa_id: string | null; es_admin_cliente: boolean | null }>;
  if (lista.length === 0) return null;
  const principal = lista.find(c => c.empresa_id === c.id) ?? lista.find(c => c.es_admin_cliente) ?? lista[0];
  return principal.id;
}

// Ficha a cuyo nombre el actor quiere cotizar o cargar un pedido, si le corresponde.
export async function cuentaParaActor(actor: Actor, cuentaId: string): Promise<{ cuenta: Cuenta; clienteId: string | null } | null> {
  if (!cuentaId || typeof cuentaId !== 'string') return null;
  const alcance = await vendedoresDeCartera(actor);
  if (alcance !== null && alcance.length === 0) return null;
  const admin = createAdminClient();
  const { data: cuenta } = await admin.from('cuentas').select('*').eq('id', cuentaId).eq('activo', true).maybeSingle();
  if (!cuenta) return null;
  if (alcance !== null && !(cuenta.vendedor_id && alcance.includes(cuenta.vendedor_id))) return null;
  return { cuenta: cuenta as Cuenta, clienteId: await usuarioDeCuenta(cuenta.id) };
}

// Ficha que el actor puede ver (staff: cualquiera, también inactivas; vendedor de Hydrom: las de su cartera activas).
export async function cuentaVisible(actor: Actor, cuentaId: string): Promise<Cuenta | null> {
  if (!cuentaId || typeof cuentaId !== 'string') return null;
  const alcance = await vendedoresDeCartera(actor);
  if (alcance !== null && alcance.length === 0) return null;
  const admin = createAdminClient();
  const { data } = await admin.from('cuentas').select('*').eq('id', cuentaId).maybeSingle();
  if (!data) return null;
  if (alcance !== null && !(data.vendedor_id && alcance.includes(data.vendedor_id))) return null;
  if (!esStaff(actor) && !data.activo) return null;
  return data as Cuenta;
}

// Ficha de vendedor de Hydrom del actor (null si es staff o no es vendedor de Hydrom).
export async function vendedorDelActor(actor: Actor): Promise<string | null> {
  const alc = await alcanceVendedor(actor);
  return alc && alc.distribuidorId === null ? alc.fichaId : null;
}

// ¿Puede el actor ver la agenda / rutas de este vendedor? Staff: de todos; vendedor: la suya (y las que cubre).
export async function puedeVerVendedor(actor: Actor, vendedorId: string): Promise<boolean> {
  if (esStaff(actor)) return true;
  const alc = await alcanceVendedor(actor);
  return !!alc && alc.distribuidorId === null && alc.fichasIds.includes(vendedorId);
}
