import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { vendedorDelActor, puedeVerVendedor } from '@/lib/cartera';
import { lunesDe, sumarDias } from '@/lib/gestiones';
import { hoyArgentina } from '@/lib/suplencias';
import { saludCartera } from '@/lib/salud';

const normZona = (z: string | null | undefined) => String(z ?? '').trim().toLowerCase();

// Semana de un vendedor de Hydrom: su ruta (zonas y clientes con su estado), los clientes de la ruta anterior que
// quedaron sin contactar y sus seguimientos pendientes. ?vendedor_id= (staff) &semana=AAAA-MM-DD (cualquier día)
export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  const url = new URL(req.url);
  const admin = createAdminClient();

  let vendedorId = url.searchParams.get('vendedor_id') || (await vendedorDelActor(actor));
  if (!vendedorId && esStaff(actor)) {
    return NextResponse.json({ error: 'Elegí un vendedor' }, { status: 400 });
  }
  if (!vendedorId || !(await puedeVerVendedor(actor, vendedorId)))
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });

  const hoy = hoyArgentina();
  const semanaParam = url.searchParams.get('semana');
  const lunes = lunesDe(/^\d{4}-\d{2}-\d{2}$/.test(semanaParam ?? '') ? semanaParam! : hoy);
  const domingo = sumarDias(lunes, 6);
  const lunesAnt = sumarDias(lunes, -7);

  const [{ data: vend }, { data: rutas }, { data: cuentas }] = await Promise.all([
    admin.from('vendedores').select('id, nombre').eq('id', vendedorId).maybeSingle(),
    admin.from('rutas').select('*').eq('vendedor_id', vendedorId).in('semana_desde', [lunes, lunesAnt]),
    admin.from('cuentas').select('id, nombre, razon_social, localidad, zona, telefono, email, contacto, codigo_bejerman')
      .eq('vendedor_id', vendedorId).eq('activo', true).order('nombre'),
  ]);
  const ruta = (rutas ?? []).find(r => r.semana_desde === lunes) ?? null;
  const rutaAnt = (rutas ?? []).find(r => r.semana_desde === lunesAnt) ?? null;
  const enZonas = (zonas: string[] | null | undefined) => {
    const zs = new Set((zonas ?? []).map(normZona));
    return (cuentas ?? []).filter(c => zs.has(normZona(c.zona)));
  };
  const deRuta = enZonas(ruta?.zonas);
  const deRutaAnt = enZonas(rutaAnt?.zonas);

  // Gestiones desde el lunes anterior hasta el domingo de esta semana (para el estado de cada cliente)
  const ids = Array.from(new Set([...deRuta, ...deRutaAnt].map(c => c.id)));
  const { data: gest } = ids.length === 0 ? { data: [] as any[] } : await admin.from('visitas')
    .select('cuenta_id, fecha, tipo, visito, contacto_efectivo, resultado').in('cuenta_id', ids).gte('fecha', lunesAnt).lte('fecha', domingo);
  const { data: ult } = ids.length === 0 ? { data: [] as any[] } : await admin.from('cuentas_ultima_gestion')
    .select('cuenta_id, ultima_gestion, ultima_visita').in('cuenta_id', ids);
  const ultima = new Map((ult ?? []).map((u: any) => [u.cuenta_id, u]));

  const estado = (cuentaId: string, desde: string, hasta: string) => {
    const g = (gest ?? []).filter((x: any) => x.cuenta_id === cuentaId && x.fecha >= desde && x.fecha <= hasta);
    if (g.some((x: any) => x.tipo === 'visita' && x.visito)) return 'visitado';
    if (g.some((x: any) => x.contacto_efectivo)) return 'contactado';
    if (g.length > 0) return 'intentado';
    return 'pendiente';
  };
  const fila = (c: any, desde: string, hasta: string) => ({
    ...c, estado: estado(c.id, desde, hasta), salud: salud.get(c.id) ?? null,
    ultima_gestion: (ultima.get(c.id) as any)?.ultima_gestion ?? null,
    ultima_visita: (ultima.get(c.id) as any)?.ultima_visita ?? null,
  });
  // Mejoras de CRM: categoría ABC, atraso según la frecuencia de contacto y clientes que se enfrían
  const salud = await saludCartera();
  const rangoCat: Record<string, number> = { A: 0, B: 1, C: 2 };
  const orden = (a: any, b: any) => (b.salud?.atraso ?? 0) - (a.salud?.atraso ?? 0)
    || (rangoCat[a.salud?.categoria] ?? 3) - (rangoCat[b.salud?.categoria] ?? 3)
    || String(a.ultima_gestion ?? '').localeCompare(String(b.ultima_gestion ?? ''));
  const clientes = deRuta.map(c => fila(c, lunes, domingo)).sort(orden);
  // De la ruta anterior: los que no se visitaron ni se contactaron (ni esa semana ni después) -> contactar por teléfono o mail
  const sinContacto = deRutaAnt.map(c => fila(c, lunesAnt, domingo))
    .filter(c => c.estado === 'pendiente' || c.estado === 'intentado').sort(orden);

  // Fuera de la ruta: A y B atrasados (contactar por teléfono o mail) y clientes que se enfrían
  const enRuta = new Set([...clientes, ...sinContacto].map(c => c.id));
  const resto = (cuentas ?? []).filter(c => !enRuta.has(c.id))
    .map(c => ({ ...c, salud: salud.get(c.id) ?? null, ultima_gestion: null as string | null }));
  const atrasados = resto.filter(c => c.salud && c.salud.categoria !== 'C' && c.salud.atraso > 0)
    .sort((a, b) => (rangoCat[a.salud!.categoria] - rangoCat[b.salud!.categoria]) || (b.salud!.atraso - a.salud!.atraso)).slice(0, 40)
    .map(c => ({ ...c, ultima_gestion: c.salud?.ultimo_contacto ?? null }));
  const enfriando = (cuentas ?? []).map(c => ({ ...c, salud: salud.get(c.id) ?? null }))
    .filter(c => c.salud?.enfriando)
    .sort((a, b) => (rangoCat[a.salud!.categoria] - rangoCat[b.salud!.categoria]) || (b.salud!.enfriando!.dias_sin_compra - a.salud!.enfriando!.dias_sin_compra));

  const { data: acc } = await admin.from('acciones')
    .select('id, cuenta_id, cliente_texto, tipo, titulo, detalle, fecha_objetivo, prioridad, origen, created_at, cuentas(nombre, localidad)')
    .eq('vendedor_id', vendedorId).eq('estado', 'pendiente')
    .order('fecha_objetivo', { ascending: true, nullsFirst: false }).limit(300);
  const acciones = (acc ?? []).map((a: any) => {
    const c = Array.isArray(a.cuentas) ? a.cuentas[0] : a.cuentas;
    return { ...a, cuentas: undefined, cuenta_nombre: c?.nombre ?? a.cliente_texto ?? null, cuenta_localidad: c?.localidad ?? null };
  });

  const { count: gestionesSemana } = await admin.from('visitas').select('id', { count: 'exact', head: true })
    .eq('vendedor_id', vendedorId).gte('fecha', lunes).lte('fecha', domingo);

  return NextResponse.json({
    vendedor: vend, hoy, semana: { desde: lunes, hasta: domingo },
    ruta: ruta ? { zonas: ruta.zonas, observaciones: ruta.observaciones } : null,
    rutaAnterior: rutaAnt ? { zonas: rutaAnt.zonas } : null,
    clientes, sinContacto, atrasados, enfriando, acciones, gestionesSemana: gestionesSemana ?? 0,
  });
}
