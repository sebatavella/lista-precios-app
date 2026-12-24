import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { vendedorDelActor, puedeVerVendedor } from '@/lib/cartera';
import { lunesDe, sumarDias } from '@/lib/gestiones';
import { leerMetas } from '@/lib/metas';
import { saludCartera } from '@/lib/salud';
import { hoyArgentina } from '@/lib/suplencias';

const reFecha = /^\d{4}-\d{2}-\d{2}$/;
const normZona = (z: any) => String(z ?? '').trim().toLowerCase();
const div = (a: number, b: number) => (b > 0 ? a / b : null);

// Indicadores de actividad y resultado de los vendedores de Hydrom en un período.
// ?vendedor_id= (staff: uno o 'todos'; vendedor: el suyo) &desde=&hasta= (por defecto, las últimas 4 semanas)
export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const url = new URL(req.url);
  const admin = createAdminClient();
  const hoy = hoyArgentina();

  let param = url.searchParams.get('vendedor_id') || '';
  if (!esStaff(actor)) param = (await vendedorDelActor(actor)) ?? '';
  if (!param) return NextResponse.json({ error: 'Elegí un vendedor' }, { status: 400 });
  if (param !== 'todos' && !(await puedeVerVendedor(actor, param))) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const hasta = reFecha.test(url.searchParams.get('hasta') ?? '') ? url.searchParams.get('hasta')! : hoy;
  const desde = reFecha.test(url.searchParams.get('desde') ?? '') ? url.searchParams.get('desde')! : sumarDias(lunesDe(hoy), -21);
  if (desde > hasta) return NextResponse.json({ error: 'El período está invertido' }, { status: 400 });

  // Vendedores del cálculo: uno, o todos los de Hydrom con cartera
  let vendedores: { id: string; nombre: string }[] = [];
  if (param === 'todos') {
    const [{ data: vs }, { data: cs }] = await Promise.all([
      admin.from('vendedores').select('id, nombre').is('distribuidor_id', null).order('nombre'),
      admin.from('cuentas').select('vendedor_id').not('vendedor_id', 'is', null),
    ]);
    const con = new Set((cs ?? []).map(c => c.vendedor_id));
    vendedores = (vs ?? []).filter(v => con.has(v.id));
  } else {
    const { data: v } = await admin.from('vendedores').select('id, nombre').eq('id', param).maybeSingle();
    if (v) vendedores = [v];
  }
  const ids = vendedores.map(v => v.id);
  if (ids.length === 0) return NextResponse.json({ error: 'No hay vendedores con cartera' }, { status: 404 });

  const lunesIni = lunesDe(desde);
  const [{ data: visitas }, { data: rutas }, { data: cuentas }, { data: docs }, { data: acciones }, metas, salud] = await Promise.all([
    admin.from('visitas').select('vendedor_id, cuenta_id, fecha, tipo, visito, contacto_efectivo, pidio_cotizacion, pedido_directo')
      .in('vendedor_id', ids).gte('fecha', lunesIni).lte('fecha', hasta).limit(20000),
    admin.from('rutas').select('vendedor_id, semana_desde, zonas').in('vendedor_id', ids).gte('semana_desde', lunesIni).lte('semana_desde', hasta),
    admin.from('cuentas').select('id, vendedor_id, zona, activo').in('vendedor_id', ids),
    admin.from('pedidos').select('id, vendedor_id, tipo_documento, estado, moneda, total, created_at, resultado, motivo_resultado, resultado_at')
      .in('vendedor_id', ids).not('cuenta_id', 'is', null).gte('created_at', desde + 'T00:00:00-03:00').lte('created_at', hasta + 'T23:59:59-03:00'),
    admin.from('acciones').select('vendedor_id, fecha_objetivo, estado, cerrada_at').in('vendedor_id', ids)
      .gte('fecha_objetivo', desde).lte('fecha_objetivo', hasta),
    leerMetas(),
    saludCartera(),
  ]);

  const enPeriodo = (f: string) => f >= desde && f <= hasta;
  function calcular(vids: Set<string>) {
    const g = (visitas ?? []).filter(v => vids.has(v.vendedor_id) && enPeriodo(v.fecha));
    const contactos = g.filter(v => v.contacto_efectivo || (v.tipo === 'visita' && v.visito)).length;
    const pidio = g.filter(v => v.pidio_cotizacion).length;
    // Cobertura de ruta: clientes de cada semana de ruta visitados en persona esa semana
    let enRuta = 0, visitadosRuta = 0;
    for (const r of (rutas ?? []).filter(r => vids.has(r.vendedor_id))) {
      const zs = new Set((r.zonas ?? []).map(normZona));
      const fin = sumarDias(r.semana_desde, 6);
      const cl = (cuentas ?? []).filter(c => c.activo && c.vendedor_id === r.vendedor_id && zs.has(normZona(c.zona)));
      const vis = new Set((visitas ?? []).filter(v => v.vendedor_id === r.vendedor_id && v.tipo === 'visita' && v.visito
        && v.fecha >= r.semana_desde && v.fecha <= fin).map(v => v.cuenta_id));
      enRuta += cl.length;
      visitadosRuta += cl.filter(c => vis.has(c.id)).length;
    }
    const cots = (docs ?? []).filter(d => vids.has(d.vendedor_id) && d.tipo_documento === 'cotizacion');
    const ganadas = cots.filter(d => d.resultado === 'ganada');
    const perdidas = cots.filter(d => d.resultado === 'perdida');
    const pedidos = (docs ?? []).filter(d => vids.has(d.vendedor_id) && d.tipo_documento === 'pedido');
    const diasCierre = ganadas.filter(d => d.resultado_at).map(d => (Date.parse(d.resultado_at) - Date.parse(d.created_at)) / 864e5);
    const motivos: Record<string, number> = {};
    for (const d of perdidas) { const m = String(d.motivo_resultado ?? 'Sin motivo').split(':')[0]; motivos[m] = (motivos[m] ?? 0) + 1; }
    const acc = (acciones ?? []).filter(a => vids.has(a.vendedor_id) && a.estado !== 'cancelada' && a.fecha_objetivo <= hoy);
    const aTiempo = acc.filter(a => a.estado === 'cerrada' && a.cerrada_at && String(a.cerrada_at).slice(0, 10) <= a.fecha_objetivo).length;
    const semanas = Math.max(1, Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5 + 1) / 7);
    const suma = (l: any[], mon: string) => l.filter(d => d.moneda === mon).reduce((a, d) => a + Number(d.total ?? 0), 0);
    // Cartera hoy: A y B al día según su frecuencia de contacto
    const cart = (cuentas ?? []).filter(c => c.activo && vids.has(c.vendedor_id)).map(c => salud.get(c.id)).filter(Boolean) as any[];
    const ab = cart.filter(s => s.categoria !== 'C');
    return {
      gestiones: g.length, visitas: g.filter(v => v.tipo === 'visita' && v.visito).length,
      distancia: g.filter(v => v.tipo !== 'visita').length, contactos, pidio, pedidosDirectos: g.filter(v => v.pedido_directo).length,
      gestionesSemana: g.length / semanas,
      enRuta, visitadosRuta,
      cotizaciones: cots.length, cotizadoARS: suma(cots, 'ARS'), cotizadoUSD: suma(cots, 'USD'),
      ganadas: ganadas.length, perdidas: perdidas.length, abiertas: cots.length - ganadas.length - perdidas.length,
      pedidos: pedidos.length, pedidoARS: suma(pedidos, 'ARS'), pedidoUSD: suma(pedidos, 'USD'),
      diasCierre: diasCierre.length ? diasCierre.reduce((a, b) => a + b, 0) / diasCierre.length : null,
      motivos, seguimientosVencian: acc.length, seguimientosATiempo: aTiempo,
      carteraAB: ab.length, carteraABalDia: ab.filter(s => s.atraso === 0).length, enfriando: cart.filter(s => s.enfriando).length,
      kpi: {
        cobertura: div(visitadosRuta, enRuta),
        gestiones_semana: g.length / semanas,
        contacto: div(contactos, g.length),
        interes: div(pidio, contactos),
        conversion: div(ganadas.length, ganadas.length + perdidas.length),
        seguimiento: div(aTiempo, acc.length),
      },
    };
  }

  // Evolución semanal (todas las semanas del período)
  const semanas: any[] = [];
  for (let s = lunesIni; s <= hasta; s = sumarDias(s, 7)) {
    const fin = sumarDias(s, 6);
    const g = (visitas ?? []).filter(v => v.fecha >= s && v.fecha <= fin);
    const rs = (rutas ?? []).filter(r => r.semana_desde === s);
    semanas.push({
      semana: s, gestiones: g.length, visitas: g.filter(v => v.tipo === 'visita' && v.visito).length,
      contactos: g.filter(v => v.contacto_efectivo || (v.tipo === 'visita' && v.visito)).length,
      pidio: g.filter(v => v.pidio_cotizacion).length,
      zonas: Array.from(new Set(rs.flatMap(r => r.zonas ?? []))),
    });
  }

  const total = calcular(new Set(ids));
  const porVendedor = vendedores.length > 1 ? vendedores.map(v => ({ ...v, ...calcular(new Set([v.id])) })) : [];
  return NextResponse.json({ desde, hasta, metas, vendedores, total, porVendedor, semanas });
}
