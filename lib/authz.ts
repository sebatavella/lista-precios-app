import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import { fichasCubiertas } from '@/lib/suplencias';

// Las server actions y las rutas /api son endpoints públicos: cualquiera con sesión
// (o sin ella) puede invocarlos. Estas funciones cortan la ejecución si quien llama
// no tiene permiso. Usan la clave de servicio solo para LEER roles y relaciones.

const STAFF = ['admin', 'supervisor'];
// Roles que trabajan en la parte técnica (codificador, catálogos técnicos, herramientas, fotos)
const TECNICO = ['admin', 'supervisor', 'ingenieria'];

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

// Admin, supervisor o Ingeniería de producto.
export function esTecnico(actor: Actor) {
  return !!actor.rol && TECNICO.includes(actor.rol);
}

// Quién puede anular reservas del codificador y cargar varios SKU a la vez.
export function puedeGestionarCodigos(actor: Actor) {
  return actor.rol === 'admin' || actor.rol === 'ingenieria';
}

// Solo admin (el supervisor no entra).
export function esAdmin(actor: Actor) {
  return actor.rol === 'admin';
}

// Para pantallas del panel que son solo del admin: al supervisor lo manda al inicio del panel.
export async function paginaSoloAdmin() {
  const actor = await getActor();
  if (!actor || !esAdmin(actor)) redirect('/admin');
  return actor;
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
// distribuidorId = null: vendedor de Hydrom (sus clientes son los clientes directos)
export type AlcanceVendedor = { fichaId: string; distribuidorId: string | null; veTodos: boolean; fichasIds: string[]; adminEmpresa: boolean };

// Si el actor es un vendedor activo de un distribuidor, devuelve a qué distribuidor
// pertenece y si puede ver todos sus clientes o solo los que tiene asignados.
export async function alcanceVendedor(actor: Actor): Promise<AlcanceVendedor | null> {
  if (actor.rol !== 'vendedor' || !actor.activo) return null;
  const admin = createAdminClient();
  const { data: v } = await admin
    .from('vendedores')
    .select('id, distribuidor_id, ve_todos_clientes, activo, admin_empresa')
    .eq('perfil_id', actor.user.id)
    .maybeSingle();
  if (!v || !v.activo) return null;
  // Además de sus clientes, ve los de los vendedores a los que está cubriendo por licencia
  const cubiertas = await fichasCubiertas(admin, v.id);
  return { fichaId: v.id, distribuidorId: v.distribuidor_id ?? null, veTodos: v.ve_todos_clientes === true || v.admin_empresa === true, fichasIds: [v.id, ...cubiertas], adminEmpresa: v.admin_empresa === true && !!v.distribuidor_id };
}

// ¿Este cliente le corresponde gestionar al distribuidor / vendedor?
function clienteEnAlcance(
  actor: Actor, alc: AlcanceVendedor | null, c: Pick<Dueno, 'distribuidor_id' | 'vendedor_id'>
) {
  if (actor.rol === 'distribuidor') return !!c.distribuidor_id && c.distribuidor_id === actor.user.id;
  if (alc) return c.distribuidor_id === alc.distribuidorId && (alc.veTodos || (!!c.vendedor_id && alc.fichasIds.includes(c.vendedor_id)));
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
    if (alc.distribuidorId === null) {
      // Vendedor de Hydrom: clientes directos (sin distribuidor); con "ve todos", los clientes
      // y distribuidores directos, nunca otros vendedores ni administradores.
      let q = admin.from('clientes').select('id, profiles!inner(rol)')
        .is('distribuidor_id', null).in('profiles.rol', ['cliente', 'distribuidor']);
      if (!alc.veTodos) q = q.in('vendedor_id', alc.fichasIds);
      const { data } = await q;
      return (data ?? []).map((c: any) => c.id as string);
    }
    let q = admin.from('clientes').select('id').eq('distribuidor_id', alc.distribuidorId);
    if (!alc.veTodos) q = q.in('vendedor_id', alc.fichasIds);
    const { data } = await q;
    return (data ?? []).map(c => c.id);
  }
  return [];
}

// ---------------------------------------------------------------------
// Cotizaciones a clientes eventuales (sin usuario): las crea un distribuidor
// o un vendedor de su equipo y quedan atadas al distribuidor.
// ---------------------------------------------------------------------
type EventualInfo = { es_eventual: boolean; eventual_distribuidor_id: string | null; creado_por: string | null };

async function eventualDe(pedidoId: string): Promise<EventualInfo | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('pedidos').select('es_eventual, eventual_distribuidor_id, creado_por').eq('id', pedidoId).maybeSingle();
  return (data as EventualInfo | null) ?? null;
}

function eventualEnAlcance(actor: Actor, alc: AlcanceVendedor | null, e: EventualInfo | null) {
  if (!e || !e.es_eventual) return false;
  if (!e.eventual_distribuidor_id) {
    // Eventual de Hydrom: lo ve quien lo creó y los vendedores de Hydrom que ven todos los clientes
    return !!alc && alc.distribuidorId === null && (alc.veTodos || e.creado_por === actor.user.id);
  }
  if (actor.rol === 'distribuidor') return e.eventual_distribuidor_id === actor.user.id;
  if (alc) return e.eventual_distribuidor_id === alc.distribuidorId && (alc.veTodos || e.creado_por === actor.user.id);
  return false;
}

// Filtro (sintaxis .or de PostgREST) con las cotizaciones que el actor gestiona:
// las de sus clientes + las de clientes eventuales que le corresponden.
export async function filtroDocumentosGestionados(actor: Actor, idsClientes: string[]): Promise<string | null> {
  const partes: string[] = [];
  if (idsClientes.length > 0) partes.push(`cliente_id.in.(${idsClientes.join(',')})`);
  if (actor.rol === 'distribuidor') {
    partes.push(`eventual_distribuidor_id.eq.${actor.user.id}`);
  } else {
    const alc = await alcanceVendedor(actor);
    if (alc && alc.distribuidorId) {
      partes.push(alc.veTodos
        ? `eventual_distribuidor_id.eq.${alc.distribuidorId}`
        : `and(es_eventual.eq.true,creado_por.eq.${actor.user.id})`);
    } else if (alc) {
      // Vendedor de Hydrom: eventuales de Hydrom (todos si ve todos los clientes, si no solo los suyos)
      partes.push(alc.veTodos
        ? `and(es_eventual.eq.true,eventual_distribuidor_id.is.null)`
        : `and(es_eventual.eq.true,eventual_distribuidor_id.is.null,creado_por.eq.${actor.user.id})`);
    }
  }
  return partes.length ? partes.join(',') : null;
}

// Quien carga en el sistema los pedidos que confirman los vendedores: admin/supervisor
// o un vendedor de Hydrom con usuario que ve todos los clientes (el backoffice).
export async function esCargadorDePedidos(actor: Actor) {
  if (esStaff(actor)) return true;
  const alc = await alcanceVendedor(actor);
  return !!alc && alc.distribuidorId === null && alc.veTodos;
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
  const alc = await alcanceVendedor(actor);
  if (clienteEnAlcance(actor, alc, dueno)) return true;
  if (eventualEnAlcance(actor, alc, await eventualDe(pedidoId))) return true;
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
  const alc = await alcanceVendedor(actor);
  const ok = !!actor.activo && !!dueno && (
    clienteEnAlcance(actor, alc, dueno) || eventualEnAlcance(actor, alc, await eventualDe(pedidoId))
  );
  if (!ok) throw new Error('Documento no encontrado');
  return actor;
}

// A qué distribuidor "representa" el actor al gestionar clientes y equipo:
// el propio distribuidor, o el distribuidor de un vendedor designado administrador adicional.
export async function distribuidorEfectivoId(actor: Actor): Promise<string | null> {
  if (actor.rol === 'distribuidor' && actor.activo) return actor.user.id;
  const alc = await alcanceVendedor(actor);
  return alc?.adminEmpresa ? alc.distribuidorId : null;
}
