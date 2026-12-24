import { telefonoVendedorEfectivo } from '@/lib/suplencias';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, puedeActuarSobreCliente, alcanceVendedor, esStaff } from '@/lib/authz';
import { enviarMail, esc, APP_URL } from '@/lib/mail';
import { TIPOS_EVENTUAL } from '@/lib/tiposEventual';
import { linkWhatsApp } from '@/lib/whatsapp';
import type { ResultadoCalculo } from '@/lib/types';
import { cuentaParaActor } from '@/lib/cartera';
import { DIAS_SEGUIMIENTO_COTIZACION, sumarDias } from '@/lib/gestiones';
import { hoyArgentina } from '@/lib/suplencias';

export async function POST(req: Request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const user = actor.user;

  const { items, notas, tipo_documento, cliente_id, eventual, a_nombre_distribuidor, cuenta_id } = await req.json();
  
  if (!Array.isArray(items) || items.length === 0)
    return NextResponse.json({ error: 'Sin items' }, { status: 400 });

  const esCotizacion = tipo_documento === 'cotizacion';

  // Vendedores de Hydrom (y staff): pueden cargar pedidos a nombre de un cliente o de un eventual.
  // Esos pedidos quedan "confirmados por el vendedor" y se derivan al backoffice para cargarlos en el sistema.
  const alcActor = await alcanceVendedor(actor);
  const hydromActor = esStaff(actor) || (!!alcActor && alcActor.distribuidorId === null);

  // Ficha de la cartera: si tiene un usuario de la lista se usa ese cliente (con sus descuentos);
  // si no, se cotiza como un eventual de Hydrom con el tipo y el descuento de la ficha.
  const cuentaSel = cuenta_id ? await cuentaParaActor(actor, cuenta_id) : null;
  if (cuenta_id && !cuentaSel) return NextResponse.json({ error: 'Cliente de cartera no encontrado' }, { status: 404 });
  const cuentaSinUsuario = !!cuentaSel && !cuentaSel.clienteId;

  // Cliente eventual (sin usuario): solo cotizaciones, solo distribuidor o su equipo,
  // con nombre y descuento escritos a mano (sin superar el descuento del distribuidor).
  let ev: { nombre: string; contacto: string | null; pct: number; distribuidorId: string | null; fichaId: string | null; hydrom: boolean; tipo: string | null } | null = null;
  if ((eventual && !cuentaSel) || cuentaSinUsuario) {
    const evIn = eventual ?? {};
    if (!esCotizacion && !hydromActor)
      return NextResponse.json({ error: 'Los clientes eventuales solo admiten cotizaciones' }, { status: 400 });

    let distribuidorId: string | null = null;
    let fichaId: string | null = null;
    let esHydrom = false;
    if (cuentaSinUsuario) {
      fichaId = alcActor?.fichaId ?? null;
      esHydrom = true;
    } else if (actor.rol === 'distribuidor' && actor.activo) {
      distribuidorId = user.id;
    } else if (alcActor) {
      distribuidorId = alcActor.distribuidorId;
      fichaId = alcActor.fichaId;
      esHydrom = distribuidorId === null;
    } else if (esStaff(actor)) {
      return NextResponse.json({ error: 'Los clientes eventuales los cargan los vendedores. Elegí un cliente existente.' }, { status: 400 });
    }
    if (!distribuidorId && !esHydrom) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

    const cta = cuentaSel?.cuenta;
    const nombre = cta ? cta.nombre : String(evIn.nombre ?? '').trim().slice(0, 120);
    if (!nombre) return NextResponse.json({ error: 'Falta el nombre del cliente' }, { status: 400 });
    const contacto = String(evIn.contacto ?? '').trim().slice(0, 160) || (cta ? cta.telefono : null) || null;  // a una ficha solo se le manda mail si el vendedor lo escribe
    // Eventual de Hydrom: se elige un tipo de cliente y uno de sus descuentos (sin descuentos por cantidad)
    let pct = 0;
    let tipoEv: string | null = null;
    if (esHydrom) {
      const tipo = TIPOS_EVENTUAL.find(t => t.id === String(evIn.tipo ?? cta?.tipo_eventual ?? ''));
      const elegido = Number(evIn.descuento_pct ?? cta?.descuento_pct);
      if (!tipo || !(tipo.pcts as readonly number[]).includes(elegido))
        return NextResponse.json({ error: 'Elegí el tipo de cliente y uno de sus descuentos' }, { status: 400 });
      pct = elegido;
      tipoEv = tipo.nombre;
    } else {
      pct = Number(evIn.descuento_pct ?? 0);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100)
        return NextResponse.json({ error: 'Descuento inválido' }, { status: 400 });

      const { data: dist } = await admin.from('clientes').select('descuento_pct, descuento_total_pct').eq('id', distribuidorId!).single();
      const tope = Number(dist?.descuento_total_pct ?? dist?.descuento_pct ?? 0);
      if (pct > tope)
        return NextResponse.json({ error: `El descuento no puede superar el del distribuidor (${tope}%)` }, { status: 400 });
    }

    ev = { nombre, contacto, pct, distribuidorId, fichaId, hydrom: esHydrom, tipo: tipoEv };
  }

  // ¿Pedido cargado por un vendedor de Hydrom a nombre de otro? -> pasa por el backoffice
  const clienteCuenta = cuentaSel?.clienteId ?? null;
  const terceroHydrom = !esCotizacion && hydromActor && (!!ev || (!!cliente_id && cliente_id !== user.id) || (!!clienteCuenta && clienteCuenta !== user.id));
  let backofficeId: string | null = null;
  let backofficeNombre: string | null = null;
  let vendedorNombre = '';
  if (terceroHydrom && alcActor) {
    const { data: fv } = await admin.from('vendedores').select('nombre, backoffice_id').eq('id', alcActor.fichaId).maybeSingle();
    vendedorNombre = fv?.nombre ?? '';
    backofficeId = fv?.backoffice_id ?? null;
    if (backofficeId) {
      const { data: bo } = await admin.from('vendedores').select('nombre').eq('perfil_id', backofficeId).maybeSingle();
      backofficeNombre = bo?.nombre ?? null;
    }
  }

  // Si viene un cliente_id (vendedor/distribuidor cotizando), usamos ese cliente.
  // Si no, usamos el usuario logueado (cliente normal).
  // En un cliente eventual el documento queda a nombre de quien lo crea.
  // El administrador adicional de un distribuidor puede pedir a Hydrom a nombre del distribuidor (con sus precios)
  const distDelAdmin = a_nombre_distribuidor === true && !ev && !!alcActor?.adminEmpresa && !!alcActor.distribuidorId && actor.activo
    ? alcActor.distribuidorId : null;
  const clienteFinalId = ev ? user.id : (clienteCuenta ?? distDelAdmin ?? (cliente_id || user.id));

  // Solo puede cotizar/pedir para sí mismo o para clientes de su red o equipo
  // (una ficha de la cartera ya se validó contra la cartera del vendedor)
  if (!distDelAdmin && !clienteCuenta && !(await puedeActuarSobreCliente(actor, clienteFinalId)))
    return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

  // 1. Traer cliente, vendedor y su teléfono
  // (vendedores!vendedor_id: hay dos relaciones entre clientes y vendedores)
  const { data: cliente } = await admin
    .from('clientes')
    .select('*, vendedores!vendedor_id(telefono_whatsapp, nombre)')
    .eq('id', clienteFinalId).single();
  
  if (!cliente) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });

  // Si el vendedor está de licencia, el aviso va al celular de su suplente
  // Sin vendedor asignado: si el cliente es de un distribuidor, el aviso va al WhatsApp del distribuidor;
  // si no, al principal de Hydrom. (Un empleado de una empresa cliente hereda el distribuidor de su empresa.)
  let telefonoDistribuidor: string | null = null;
  if (!cliente.vendedor_id) {
    let distId: string | null = cliente.distribuidor_id ?? null;
    if (!distId && cliente.empresa_id && cliente.empresa_id !== cliente.id) {
      const { data: emp } = await admin.from('clientes').select('distribuidor_id').eq('id', cliente.empresa_id).maybeSingle();
      distId = emp?.distribuidor_id ?? null;
    }
    if (distId) {
      const { data: d } = await admin.from('clientes').select('telefono').eq('id', distId).maybeSingle();
      const num = String(d?.telefono ?? '').replace(/\D/g, '');
      telefonoDistribuidor = num.length >= 10 ? num : null;
    }
  }
  const telefonoVendedor = (await telefonoVendedorEfectivo(admin, cliente.vendedor_id))
    ?? cliente.vendedores?.telefono_whatsapp
    ?? telefonoDistribuidor
    ?? (await admin.from('config').select('value').eq('key', 'whatsapp_default').single()).data?.value?.replace(/"/g, '')
    ?? '';

  // 2. Traer la versión actual de la lista
  const { data: configVersion } = await admin
    .from('config')
    .select('value')
    .eq('key', 'lista_version')
    .single();
  const versionActual = configVersion?.value?.replace(/"/g, '') || 'Actual';

  // 3. Traer productos para saber la moneda
  const { data: productos } = await supabase
    .from('productos').select('id, moneda').in('id', items.map((i: any) => i.producto_id));

  const porMoneda: Record<'ARS' | 'USD', any[]> = { ARS: [], USD: [] };
  for (const it of items) {
    const p = productos?.find(x => x.id === it.producto_id);
    if (p) porMoneda[p.moneda as 'ARS' | 'USD'].push(it);
  }

  const pedidosCreados: Array<{ id: string; numero: number; link: string; moneda: string; derivado?: boolean }> = [];

  // 4. Calcular fecha de vencimiento para cotizaciones (15 días)
  const fechaVencimiento = esCotizacion 
    ? new Date(new Date().getTime() + 15 * 24 * 60 * 60 * 1000).toISOString() 
    : null;

  // 5. Procesar cada moneda por separado
  for (const m of ['ARS', 'USD'] as const) {
    if (porMoneda[m].length === 0) continue;

    const { data: calc, error: errCalc } = await admin.rpc('calcular_pedido', {
      p_cliente_id: clienteFinalId, p_items: porMoneda[m]
    });
    if (errCalc) return NextResponse.json({ error: errCalc.message }, { status: 400 });
    let c = calc as ResultadoCalculo;

    // Eventual de Hydrom: sin descuentos por cantidad, a precio de lista
    if (ev?.hydrom) {
      const rr = (n: number) => Math.round(n * 100) / 100;
      const its = c.items.map(i => ({ ...i, descuento_cantidad_pct: 0, precio_neto_con_dto_cant: i.precio_neto_snapshot, subtotal_neto_linea: rr(i.precio_neto_snapshot * i.cantidad) }));
      c = { ...c, items: its, subtotal_neto_bruto: rr(its.reduce((a, i) => a + i.subtotal_neto_linea, 0)) };
    }

    // Cliente eventual: se reemplaza el descuento del cliente por el escrito a mano
    // (los descuentos por cantidad siguen las reglas de quien cotiza).
    if (ev) {
      const r2 = (n: number) => Math.round(n * 100) / 100;
      const bruto = c.subtotal_neto_bruto;
      const montoDto = r2(bruto * ev.pct / 100);
      const final = r2(bruto - montoDto);
      const iva = r2(c.items.reduce(
        (acc, i) => acc + r2(i.subtotal_neto_linea * (1 - ev!.pct / 100) * (i.iva_pct_snapshot / 100)), 0));
      c = { ...c, descuento_cliente_monto: montoDto, subtotal_neto_final: final, iva_monto: iva, total: r2(final + iva) };
    }

    // Insertar el pedido/cotización
    const { data: pedido, error: errPed } = await admin.from('pedidos').insert({
      cliente_id: clienteFinalId,
      vendedor_id: ev ? (cuentaSel?.cuenta.vendedor_id ?? ev.fichaId) : (cuentaSel?.cuenta.vendedor_id ?? cliente.vendedor_id),
      cuenta_id: cuentaSel?.cuenta.id ?? null,
      moneda: m,
      estado: esCotizacion ? 'borrador' : terceroHydrom ? 'confirmado_vendedor' : 'pendiente',
      derivado_a: terceroHydrom ? backofficeId : null,
      confirmado_vendedor_at: terceroHydrom ? new Date().toISOString() : null,
      tipo_documento: esCotizacion ? 'cotizacion' : 'pedido',
      subtotal_neto_bruto: c.subtotal_neto_bruto,
      descuento_cliente_monto: c.descuento_cliente_monto,
      subtotal_neto_final: c.subtotal_neto_final,
      iva_monto: c.iva_monto,
      total: c.total,
      notas: ev?.tipo ? [`${cuentaSel ? 'Cliente de cartera' : 'Cliente eventual'}: ${ev.tipo}`, notas].filter(Boolean).join(' · ') : (notas ?? null),
      version_lista: versionActual,
      fecha_vencimiento: fechaVencimiento,
      creado_por: user.id, // quién lo creó
      es_eventual: !!ev,
      cliente_eventual_nombre: ev?.nombre ?? null,
      cliente_eventual_contacto: ev?.contacto ?? null,
      descuento_eventual_pct: ev ? ev.pct : null,
      eventual_distribuidor_id: ev?.distribuidorId ?? null,
    }).select('id, numero').single();
    
    if (errPed) return NextResponse.json({ error: errPed.message }, { status: 500 });

    // Insertar los items
    const itemsInsert = c.items.map(i => ({
      pedido_id: pedido.id,
      producto_id: i.producto_id,
      sku_snapshot: i.sku,
      nombre_snapshot: i.nombre,
      cantidad: i.cantidad,
      precio_neto_snapshot: i.precio_neto_snapshot,
      iva_pct_snapshot: i.iva_pct_snapshot,
      descuento_cantidad_pct: i.descuento_cantidad_pct,
      precio_neto_con_dto_cant: i.precio_neto_con_dto_cant,
      subtotal_neto_linea: i.subtotal_neto_linea
    }));
    
    const { error: errItems } = await admin.from('pedido_items').insert(itemsInsert);
    if (errItems) return NextResponse.json({ error: errItems.message }, { status: 500 });

    // Cotización a un cliente de la cartera: seguimiento automático a los DIAS_SEGUIMIENTO_COTIZACION días.
    // Se cierra solo cuando la cotización se confirma o se convierte en pedido (trigger cotizacion_ganada).
    if (esCotizacion && cuentaSel) {
      const { error: errAcc } = await admin.from('acciones').insert({
        cuenta_id: cuentaSel.cuenta.id,
        vendedor_id: cuentaSel.cuenta.vendedor_id ?? alcActor?.fichaId ?? null,
        origen: 'cotizacion', origen_id: pedido.id, tipo: 'Seguimiento',
        titulo: `Seguimiento de la cotización #${pedido.numero} (${m})`,
        detalle: `Total ${c.total} ${m}. Preguntar si la recibió y si avanza; si no, registrar el motivo.`,
        fecha_objetivo: sumarDias(hoyArgentina(), DIAS_SEGUIMIENTO_COTIZACION), prioridad: 'media', creado_por: user.id,
      });
      if (errAcc) console.error('Seguimiento automático de la cotización', pedido.id, errAcc.message);
    }

    // Generar PDF
    // Se llama a la ruta del PDF reenviando la sesión del usuario (si no, la ruta lo rechaza)
    let pdfUrl = '';
    try {
      const origen = new URL(req.url).origin;
      const pdfRes = await fetch(`${origen}/api/pedidos/${pedido.id}/pdf`, {
        headers: { cookie: req.headers.get('cookie') ?? '' },
      });
      if (pdfRes.ok) {
        const pdfJson = await pdfRes.json();
        pdfUrl = pdfJson.url ?? '';
      } else {
        console.error('PDF pedido', pedido.id, pdfRes.status, await pdfRes.text());
      }
    } catch (e) {
      console.error('Error generando PDF del pedido', pedido.id, e);
    }

    if (esCotizacion) {
      pedidosCreados.push({ id: pedido.id, numero: pedido.numero, link: pdfUrl, moneda: m });
    } else if (terceroHydrom) {
      // Avisos por mail: al backoffice asignado y, si es un eventual con mail, al cliente
      const { data: perfCli } = ev ? { data: null } : await admin.from('profiles').select('nombre').eq('id', clienteFinalId).maybeSingle();
      const nombreCliente: string = ev ? ev.nombre : (perfCli?.nombre || cliente.email);
      const filas = c.items.map(i => `<tr><td>${esc(i.sku)}</td><td>${esc(i.nombre)}</td><td style="text-align:right">${esc(i.cantidad)}</td></tr>`).join('');
      const tabla = `<table cellpadding="4" style="border-collapse:collapse"><tr><th align="left">Código</th><th align="left">Producto</th><th>Cant.</th></tr>${filas}</table>`;
      const pdfLink = pdfUrl ? `<p><a href="${pdfUrl}">Ver / descargar PDF</a></p>` : '';
      try {
        if (backofficeId) {
          const { data: bo } = await admin.from('clientes').select('email').eq('id', backofficeId).maybeSingle();
          if (bo?.email) await enviarMail({
            to: bo.email,
            subject: `Pedido #${pedido.numero} para cargar - ${nombreCliente}`,
            html: `<p>${esc(vendedorNombre || 'Un vendedor')} confirmó el pedido #${pedido.numero} (${m}) de <b>${esc(nombreCliente)}</b>. Está pendiente de carga en el sistema.</p>${tabla}${pdfLink}<p><a href="${APP_URL}/distribuidor/cargar">Ir a Pedidos a cargar</a></p>`,
          });
        }
        if (ev?.contacto && /^\S+@\S+\.\S+$/.test(ev.contacto)) {
          await enviarMail({
            to: ev.contacto,
            subject: `Recibimos tu pedido #${pedido.numero} - Hydrom`,
            html: `<p>Hola ${esc(ev.nombre)}, recibimos tu pedido #${pedido.numero} (${m}) en Hydrom Oleodinámica S.R.L.</p>${tabla}${pdfLink}<p>Total: ${esc(c.total)} ${m} (IVA incluido). Pedido sujeto a confirmación de stock.</p>`,
          });
        }
      } catch (e) { console.error('Error enviando avisos del pedido', pedido.id, e); }
      pedidosCreados.push({ id: pedido.id, numero: pedido.numero, link: '', moneda: m, derivado: true });
    } else {
      const mensaje = `Hola, te envío el detalle del Pedido #${pedido.numero} (${m}).\n\nPodés descargar el PDF acá: ${pdfUrl}\n\n_Pedido sujeto a confirmación de stock._`;
      const link = linkWhatsApp(telefonoVendedor, mensaje);
      pedidosCreados.push({ id: pedido.id, numero: pedido.numero, link, moneda: m });
    }
  }

  return NextResponse.json({ pedidos: pedidosCreados, backoffice: backofficeNombre, sinBackoffice: terceroHydrom && !backofficeId });
}