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

type Dueno = { id: string; empresa_id: string | null; distribuidor_id: string | null };

// Cliente dueño de un pedido o cotización.
async function duenoDe(pedidoId: string): Promise<Dueno | null> {
  const admin = createAdminClient();
  const { data: p } = await admin
    .from('pedidos').select('cliente_id').eq('id', pedidoId).maybeSingle();
  if (!p) return null;
  const { data: c } = await admin
    .from('clientes').select('id, empresa_id, distribuidor_id').eq('id', p.cliente_id).maybeSingle();
  return (c as Dueno | null) ?? null;
}

// Puede ver u operar un pedido: admin/supervisor, el cliente dueño,
// alguien de su misma empresa, o su distribuidor.
export async function puedeAccederAlPedido(actor: Actor, pedidoId: string) {
  if (esStaff(actor)) return true;
  if (!actor.activo) return false;
  const dueno = await duenoDe(pedidoId);
  if (!dueno) return false;
  if (dueno.id === actor.user.id) return true;
  if (dueno.distribuidor_id && dueno.distribuidor_id === actor.user.id) return true;
  if (actor.empresaId && dueno.empresa_id === actor.empresaId) return true;
  return false;
}

export async function requireAccesoPedido(pedidoId: string) {
  const actor = await getActor();
  if (!actor) throw new Error('No autenticado');
  if (!(await puedeAccederAlPedido(actor, pedidoId))) throw new Error('Documento no encontrado');
  return actor;
}

// Acciones del distribuidor sobre las cotizaciones de sus clientes:
// solo admin/supervisor o el distribuidor asignado a ese cliente.
export async function requireDistribuidorDelPedido(pedidoId: string) {
  const actor = await getActor();
  if (!actor) throw new Error('No autenticado');
  if (esStaff(actor)) return actor;
  const dueno = await duenoDe(pedidoId);
  if (!actor.activo || !dueno || dueno.distribuidor_id !== actor.user.id) {
    throw new Error('Documento no encontrado');
  }
  return actor;
}
