import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { getActor, esAdmin as esAdminRol, alcanceVendedor } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { enviarAcceso } from '@/lib/acceso';

export const runtime = 'nodejs';

// Equipo de ventas. Lo gestiona el propio distribuidor (sus vendedores) o el admin/supervisor
// (los vendedores de Hydrom, sin distribuidor).
// accion: 'crear' | 'dar_acceso' | 'permisos' | 'activo' | 'borrar' | 'email'
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  // Los vendedores de Hydrom los gestiona solo el admin (el supervisor no)
  const esAdmin = esAdminRol(actor);
  // Administrador adicional de un distribuidor: un vendedor del distribuidor con permiso de administrar el equipo
  const alcance = !esAdmin && actor.rol === 'vendedor' ? await alcanceVendedor(actor) : null;
  const coAdmin = alcance?.adminEmpresa ? alcance : null;
  if (!esAdmin && !coAdmin && (actor.rol !== 'distribuidor' || !actor.activo))
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  // null = vendedores de Hydrom
  const miId: string | null = esAdmin ? null : coAdmin ? coAdmin.distribuidorId : actor.user.id;
  const body = await req.json();
  const admin = createAdminClient();

  // Ficha del vendedor, siempre verificando que sea de este distribuidor
  async function fichaPropia(id: unknown) {
    if (typeof id !== 'string') return null;
    const q = admin.from('vendedores').select('*').eq('id', id);
    const { data } = await (miId === null ? q.is('distribuidor_id', null) : q.eq('distribuidor_id', miId)).maybeSingle();
    // El administrador adicional no puede tocar al otro administrador ni a sí mismo
    if (data && coAdmin && (data.admin_empresa === true || data.id === coAdmin.fichaId)) return null;
    return data;
  }

  // Crea el usuario de acceso (rol vendedor) y devuelve su id
  async function crearUsuario(email: string, nombre: string) {
    const { data: nuevo, error } = await admin.auth.admin.createUser({
      email,
      password: randomBytes(24).toString('base64url'),
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    const uid = nuevo.user.id;
    try {
      const { error: e1 } = await admin.from('profiles').upsert({ id: uid, rol: 'vendedor', nombre });
      if (e1) throw new Error(e1.message);
      const { error: e2 } = await admin.from('clientes').insert({
        id: uid, email, descuento_pct: 0, activo: true, empresa_id: uid, es_admin_cliente: false,
      });
      if (e2) throw new Error(e2.message);
    } catch (e) {
      await admin.from('clientes').delete().eq('id', uid);
      await admin.from('profiles').delete().eq('id', uid);
      await admin.auth.admin.deleteUser(uid);
      throw e;
    }
    return uid;
  }

  try {
    switch (body.accion) {
      case 'listar': {
        const q = admin.from('vendedores').select('*').order('nombre');
        const { data, error } = await (miId === null ? q.is('distribuidor_id', null) : q.eq('distribuidor_id', miId));
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        const vendedores = (data ?? []).map(v => ({ ...v, protegido: !!coAdmin && (v.admin_empresa === true || v.id === coAdmin.fichaId) }));
        return NextResponse.json({ vendedores, puedeDesignarAdmin: !coAdmin });
      }

      // Designar o quitar al administrador adicional (solo el titular, o Hydrom)
      case 'admin_empresa': {
        if (coAdmin) return NextResponse.json({ error: 'Solo el titular puede designar administradores.' }, { status: 403 });
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        const quiere = body.admin_empresa === true;
        if (quiere && !f.perfil_id) return NextResponse.json({ error: 'Primero dale usuario de acceso.' }, { status: 400 });
        if (quiere && miId === null) return NextResponse.json({ error: 'Los administradores adicionales son de las empresas distribuidoras.' }, { status: 400 });
        await admin.from('vendedores').update({ admin_empresa: quiere, ...(quiere ? { ve_todos_clientes: true } : {}) }).eq('id', f.id);
        return NextResponse.json({ ok: true });
      }

      case 'crear': {
        const nombre = String(body.nombre ?? '').trim();
        const email = String(body.email ?? '').trim().toLowerCase() || null;
        const tel = String(body.telefono ?? '').replace(/\D/g, '');
        const conAcceso = body.con_acceso === true;
        if (!nombre) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
        if (tel.length < 10)
          return NextResponse.json({ error: 'Ingresá el celular completo, con código de país (ej: 5493511234567).' }, { status: 400 });
        if (conAcceso && !email)
          return NextResponse.json({ error: 'Para darle usuario hace falta su email.' }, { status: 400 });

        let perfilId: string | null = null;
        if (conAcceso) perfilId = await crearUsuario(email!, nombre);

        const { error } = await admin.from('vendedores').insert({
          nombre, email, telefono_whatsapp: tel, distribuidor_id: miId,
          perfil_id: perfilId, ve_todos_clientes: body.ve_todos_clientes === true,
        });
        if (error) {
          if (perfilId) {
            await admin.from('clientes').delete().eq('id', perfilId);
            await admin.from('profiles').delete().eq('id', perfilId);
            await admin.auth.admin.deleteUser(perfilId);
          }
          return NextResponse.json({ error: error.message }, { status: 400 });
        }

        let mailEnviado = false, linkAcceso: string | null = null;
        if (perfilId) {
          const r = await enviarAcceso(admin, email!, nombre);
          mailEnviado = r.mailEnviado;
          if (!r.mailEnviado) linkAcceso = r.link;
        }
        return NextResponse.json({ ok: true, conAcceso: !!perfilId, mailEnviado, linkAcceso });
      }

      case 'dar_acceso': {
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        if (f.perfil_id) return NextResponse.json({ error: 'Ya tiene usuario' }, { status: 400 });
        if (!f.email) return NextResponse.json({ error: 'Cargale primero un email.' }, { status: 400 });

        const uid = await crearUsuario(String(f.email).toLowerCase(), f.nombre);
        await admin.from('vendedores').update({ perfil_id: uid }).eq('id', f.id);
        const r = await enviarAcceso(admin, String(f.email).toLowerCase(), f.nombre);
        return NextResponse.json({ ok: true, mailEnviado: r.mailEnviado, linkAcceso: r.mailEnviado ? null : r.link });
      }

      case 'email': {
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        if (f.perfil_id) return NextResponse.json({ error: 'Ya tiene usuario: no se puede cambiar el email' }, { status: 400 });
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          return NextResponse.json({ error: 'Email inválido' }, { status: 400 });
        await admin.from('vendedores').update({ email }).eq('id', f.id);
        return NextResponse.json({ ok: true });
      }

      case 'backoffice': {
        // Solo el admin asigna el backoffice de los vendedores de Hydrom
        if (miId !== null) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        let perfil: string | null = null;
        if (body.backoffice_perfil_id) {
          const { data: b } = await admin.from('vendedores')
            .select('perfil_id, activo, ve_todos_clientes, distribuidor_id')
            .eq('perfil_id', String(body.backoffice_perfil_id)).maybeSingle();
          if (!b || !b.activo || b.distribuidor_id !== null || b.ve_todos_clientes !== true)
            return NextResponse.json({ error: 'El backoffice tiene que ser un vendedor de Hydrom con usuario que ve todos los clientes.' }, { status: 400 });
          perfil = b.perfil_id;
        }
        await admin.from('vendedores').update({ backoffice_id: perfil }).eq('id', f.id);
        return NextResponse.json({ ok: true });
      }

      case 'permisos': {
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        await admin.from('vendedores').update({ ve_todos_clientes: body.ve_todos_clientes === true }).eq('id', f.id);
        return NextResponse.json({ ok: true });
      }

      case 'activo': {
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        const activo = body.activo === true;
        await admin.from('vendedores').update({ activo }).eq('id', f.id);
        if (f.perfil_id) await admin.from('clientes').update({ activo }).eq('id', f.perfil_id);
        return NextResponse.json({ ok: true });
      }

      case 'borrar': {
        const f = await fichaPropia(body.vendedor_id);
        if (!f) return NextResponse.json({ error: 'Vendedor no encontrado' }, { status: 404 });
        if (f.perfil_id) {
          // Con usuario: se desactiva (conserva su historial) y ya no puede entrar
          await admin.from('vendedores').update({ activo: false }).eq('id', f.id);
          await admin.from('clientes').update({ activo: false }).eq('id', f.perfil_id);
          return NextResponse.json({ ok: true, desactivado: true });
        }
        const { error } = await admin.from('vendedores').delete().eq('id', f.id);
        if (error) return NextResponse.json({ error: 'No se pudo borrar (tiene clientes asignados). Desactivalo.' }, { status: 400 });
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Error' }, { status: 400 });
  }
}
