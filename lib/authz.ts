import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Las server actions y las rutas /api son endpoints públicos: cualquiera con sesión
// (o sin ella) puede invocarlos. Estas funciones cortan la ejecución si quien llama
// no tiene permiso. Usan la clave de servicio solo para LEER roles y relaciones.

const STAFF = ['admin', 'supervisor'];

export type Actor = {
  user: User;
  rol: string | null;
  empresaId: string | null;
  activo: boolean;
};

// Quién está llamando: usuario con sesión, su rol y su empresa. null si no hay sesión.
export async function getActor(): Promise<Actor | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminClient();
  const [{ data: prof }, { data: cli }] = await Promise.all([
    admin.from('profiles').select('rol').eq('id', user.id).maybeSingle(),
    admin.from('clientes').select('empresa_id, activo').eq('id', user.id).maybeSingle(),
  ]);

  return {
    user,
    rol: prof?.rol ?? null,
    empresaId: cli?.empresa_id ?? null,
    activo: cli?.activo === true,
  };
}

export function esStaff(actor: Actor) {
  return !!actor.rol && STAFF.includes(actor.rol);
}

// Solo admin o supervisor.
export async function requireStaff() {
  const actor = await getActor();
  if (!actor) throw new Error('No autenticado');
  if (!esStaff(actor)) throw new Error('Sin permiso');
  return actor.user;
}

type Dueno = {
  id: string; empresa_id: string | null; distribuidor_id: string | null; vendedor_id: string | null;
};

// Cliente dueño de un pedido o cotización.
async function duenoDe(pedidoId: string): Promise<Dueno | null> {
  const admin = createAdminClient();
  const { data: p } = await admin
    .from('pedidos').select('cliente_id').eq('id', pedidoId).maybeSingle();
  if (!p) return null;
  const { data: c } = await admin
    .from('clientes').select('id, empresa_id, distribuidor_id, vendedor_id').eq('id', p.cliente_id).maybeSingle();
  return (c as Dueno | null) ?? null;
}

// ---------------------------------------------------------------------
// Equipo de un distribuidor: vendedores con usuario propio
// ---------------------------------------------------------------------
export type AlcanceVendedor = { fichaId: string; distribuidorId: string; veTodos: boolean };

// Si el actor es un vendedor activo de un distribuidor, devuelve a qué distribuidor
// pertenece y si puede ver todos sus clientes o solo los que tiene asignados.
export async function alcanceVendedor(actor: Actor): Promise<AlcanceVendedor | null> {
  if (actor.rol !== 'vendedor' || !actor.activo) return null;
  const admin = createAdminClient();
  const { data: v } = await admin
    .from('vendedores')
    .select('id, distribuidor_id, ve_todos_clientes, activo')
    .eq('perfil_id', actor.user.id)
    .maybeSingle();
  if (!v || !v.activo || !v.distribuidor_id) return null;
  return { fichaId: v.id, distribuidorId: v.distribuidor_id, veTodos: v.ve_todos_clientes === true };
}

// ¿Este cliente le corresponde gestionar al distribuidor / vendedor?
function clienteEnAlcance(
  actor: Actor, alc: AlcanceVendedor | null, c: Pick<Dueno, 'distribuidor_id' | 'vendedor_id'>
) {
  if (actor.rol === 'distribuidor') return !!c.distribuidor_id && c.distribuidor_id === actor.user.id;
  if (alc) return c.distribuidor_id === alc.distribuidorId && (alc.veTodos || c.vendedor_id === alc.fichaId);
  return false;
}

// Ids de los clientes que el actor gestiona (distribuidor o vendedor).
// null = todos (admin/supervisor).
export async function clientesGestionados(actor: Actor): Promise<string[] | null> {
  if (esStaff(actor)) return null;
  if (!actor.activo) return [];
  const admin = createAdminClient();

  if (actor.rol === 'distribuidor') {
    const { data } = await admin.from('clientes').select('id').eq('distribuidor_id', actor.user.id);
    return (data ?? []).map(c => c.id);
  }

  const alc = await alcanceVendedor(actor);
  if (alc) {
    let q = admin.from('clientes').select('id').eq('distribuidor_id', alc.distribuidorId);
    if (!alc.veTodos) q = q.eq('vendedor_id', alc.fichaId);
    const { data } = await q;
    return (data ?? []).map(c => c.id);
  }
  return [];
}

// Puede crear cotizaciones / pedidos a nombre de este cliente.
export async function puedeActuarSobreCliente(actor: Actor, clienteId: string) {
  if (esStaff(actor)) return true;
  if (!actor.activo) return false;
  if (clienteId === actor.user.id) return true;
  const ids = await clientesGestionados(actor);
  return !!ids && ids.includes(clienteId);
}

// Puede ver u operar un pedido: admin/supervisor, el cliente dueño,
// alguien de su misma empresa, su distribuidor, o un vendedor de ese distribuidor
// (si el cliente le corresponde).
export async function puedeAccederAlPedido(actor: Actor, pedidoId: string) {
  if (esStaff(actor)) return true;
  if (!actor.activo) return false;
  const dueno = await duenoDe(pedidoId);
  if (!dueno) return false;
  if (dueno.id === actor.user.id) return true;
  if (actor.empresaId && dueno.empresa_id === actor.empresaId) return true;
  if (clienteEnAlcance(actor, await alcanceVendedor(actor), dueno)) return true;
  return false;
}

export async function requireAccesoPedido(pedidoId: string) {
  const actor = await getActor();
  if (!actor) throw new Error('No autenticado');
  if (!(await puedeAccederAlPedido(actor, pedidoId))) throw new Error('Documento no encontrado');
  return actor;
}

// Acciones sobre las cotizaciones de los clientes de un distribuidor:
// admin/supervisor, el distribuidor, o un vendedor de su equipo (según su alcance).
export async function requireDistribuidorDelPedido(pedidoId: string) {
  const actor = await getActor();
  if (!actor) throw new Error('No autenticado');
  if (esStaff(actor)) return actor;
  const dueno = await duenoDe(pedidoId);
  if (!actor.activo || !dueno || !clienteEnAlcance(actor, await alcanceVendedor(actor), dueno)) {
    throw new Error('Documento no encontrado');
  }
  return actor;
}
