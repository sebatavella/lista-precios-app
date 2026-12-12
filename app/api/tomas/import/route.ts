import { NextResponse } from 'next/server';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import { limpiarToma } from '@/lib/tomasConfig';

export const maxDuration = 60;

// Importa filas de un Excel/CSV. modo "reemplazar": borra todo y carga estas filas; "agregar": suma a lo que hay.
// Acepta las columnas del programa anterior (cod_hydrom_nir, cod_hydrom con 11 dígitos) y las de la exportación de la app.
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  const { filas, modo } = await req.json().catch(() => ({}));
  if (!Array.isArray(filas) || filas.length === 0) return NextResponse.json({ error: 'El archivo no tiene filas' }, { status: 400 });
  if (modo !== 'reemplazar' && modo !== 'agregar') return NextResponse.json({ error: 'Modo inválido' }, { status: 400 });

  const validos: any[] = []; const errores: { fila: number; error: string }[] = [];
  filas.forEach((raw: any, i: number) => {
    const r = { ...raw };
    if (r.cod_alternativa == null && r.cod_hydrom_nir != null) r.cod_alternativa = r.cod_hydrom_nir;
    if (r.sku == null && r.cod_hydrom != null) r.sku = r.cod_hydrom;
    const v = limpiarToma(r);
    if (v.ok) validos.push(v.data); else errores.push({ fila: i + 2, error: v.error });
  });
  if (validos.length === 0) return NextResponse.json({ error: 'Ninguna fila válida', errores: errores.slice(0, 20) }, { status: 400 });
  if (errores.length > 0 && modo === 'reemplazar') {
    return NextResponse.json({ error: `Hay ${errores.length} fila(s) con errores; no se reemplazó nada. Corregilas y volvé a subir.`, errores: errores.slice(0, 20) }, { status: 400 });
  }

  const admin = createAdminClient();
  let base = 0;
  if (modo === 'reemplazar') {
    const { error } = await admin.from('tomas_fuerza').delete().not('id', 'is', null);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { data: ult } = await admin.from('tomas_fuerza').select('orden').order('orden', { ascending: false }).limit(1);
    base = ult?.[0]?.orden ?? 0;
  }
  const rows = validos.map((d, i) => ({ ...d, orden: base + i + 1 }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from('tomas_fuerza').insert(rows.slice(i, i + 500));
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, cargados: rows.length, errores: errores.slice(0, 20), con_errores: errores.length });
}
