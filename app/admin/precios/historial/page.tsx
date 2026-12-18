import { createAdminClient } from '@/lib/supabase/admin';
import { paginaSoloAdmin } from '@/lib/authz';

export const dynamic = 'force-dynamic';

const fmt = (n: number | null, m: string) => n === null ? '—' : (m === 'USD' ? 'USD ' : '$ ') + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MOTIVOS: Record<string, string> = { aumento: 'Aumento', costo: 'Carga de costo', 'reversión': 'Reversión' };

export default async function HistorialPrecio({ searchParams }: { searchParams: Promise<{ q?: string; dto?: string }> }) {
  await paginaSoloAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const dtoTxt = (sp.dto ?? '').trim();
  // Descuentos en %, encadenados: "35 10 18" o "35+10+18" (coma o punto decimal)
  const descuentos = dtoTxt.split(/[\s+;/]+/).filter(Boolean).map(x => Number(x.replace(',', '.'))).filter(n => Number.isFinite(n) && n > 0 && n < 100);
  const admin = createAdminClient();

  let producto: any = null; let candidatos: any[] = []; let hist: any[] = [];
  if (q) {
    const { data } = await admin.from('productos').select('id, sku, nombre, moneda, precio_neto, costo, costo_fecha, margen')
      .or(`sku.eq.${q.replace(/[,()]/g, '')},sku.ilike.%${q.replace(/[,()%]/g, '')}%,nombre.ilike.%${q.replace(/[,()%]/g, '')}%`).order('sku').limit(15);
    const lista = data ?? [];
    producto = lista.find(p => p.sku === q) ?? (lista.length === 1 ? lista[0] : null);
    if (!producto) candidatos = lista;
    if (producto) {
      const r = await admin.from('historial_precios').select('id, precio_anterior, precio_nuevo, moneda, motivo, detalle, created_at')
        .eq('producto_id', producto.id).order('created_at', { ascending: false }).limit(200);
      hist = r.data ?? [];
    }
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-baseline gap-3">
        <h1 className="text-2xl font-semibold">Historial de precios de un producto</h1>
        <a href="/admin/precios" className="text-sm text-brand-600 hover:underline">← Volver a Precios</a>
      </div>
      <form className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[14rem]">
          <label className="text-xs font-medium text-slate-500">Producto</label>
          <input name="q" defaultValue={q} className="input" placeholder="Código o nombre del producto" autoFocus />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Descuentos % (opcional)</label>
          <input name="dto" defaultValue={dtoTxt} className="input w-48" placeholder="ej: 35 10 18" />
        </div>
        <button className="btn-primary" type="submit">Buscar</button>
      </form>

      {q && !producto && candidatos.length === 0 && <p className="text-sm text-slate-500">No encontré productos con “{q}”.</p>}
      {candidatos.length > 0 && (
        <div className="card text-sm space-y-1">
          <div className="text-slate-500">Elegí uno:</div>
          {candidatos.map(p => (
            <div key={p.id}><a className="text-brand-600 hover:underline" href={`?q=${encodeURIComponent(p.sku)}${dtoTxt ? `&dto=${encodeURIComponent(dtoTxt)}` : ''}`}><span className="font-mono">{p.sku}</span> — {p.nombre}</a></div>
          ))}
        </div>
      )}

      {producto && (
        <div className="space-y-3">
          <div className="card text-sm">
            <div className="font-semibold"><span className="font-mono">{producto.sku}</span> — {producto.nombre}</div>
            <div className="text-slate-600 mt-1">
              Precio actual: <b>{fmt(producto.precio_neto, String(producto.moneda))}</b>
              {producto.costo !== null && <> · Costo: {fmt(producto.costo, String(producto.moneda))}{producto.costo_fecha ? ` (${String(producto.costo_fecha).split('-').reverse().join('/')})` : ''}</>}
              {producto.margen !== null && <> · Margen propio: {String(producto.margen).replace('.', ',')}</>}
            </div>
          </div>
          {descuentos.length > 0 && (() => {
            const lista = producto.precio_neto === null ? null : Number(producto.precio_neto);
            const costo = producto.costo === null ? null : Number(producto.costo);
            const final = lista === null ? null : descuentos.reduce((a, d) => a * (1 - d / 100), lista);
            const mon = String(producto.moneda);
            const pct = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '%';
            return (
              <div className="card text-sm space-y-1">
                <div className="font-semibold">Con descuentos {descuentos.map(d => pct(d)).join(' + ')} (encadenados)</div>
                {final === null ? <div className="text-slate-500">El producto no tiene precio.</div> : (
                  <>
                    <div>Precio de lista {fmt(lista, mon)} → <b>{fmt(Math.round(final * 100) / 100, mon)}</b> <span className="text-slate-500">(descuento total {pct((1 - final / lista!) * 100)})</span></div>
                    {costo === null || costo <= 0 ? <div className="text-slate-500">Sin costo cargado: no se puede calcular el markup.</div> : (
                      <div>
                        Costo {fmt(costo, mon)} · Markup: <b>×{(final / costo).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</b>
                        <span className="text-slate-500"> ({pct((final / costo - 1) * 100)} sobre el costo; {pct((1 - costo / final) * 100)} de margen sobre la venta)</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500"><tr><th className="py-2">Fecha</th><th>Motivo</th><th className="text-right">Antes</th><th className="text-right">Después</th><th className="pl-4">Detalle</th></tr></thead>
              <tbody>
                {hist.map(h => (
                  <tr key={h.id} className="border-t border-slate-100">
                    <td className="py-1.5 whitespace-nowrap">{new Date(h.created_at).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td>{MOTIVOS[h.motivo] ?? h.motivo}</td>
                    <td className="text-right">{fmt(h.precio_anterior, h.moneda)}</td>
                    <td className="text-right font-medium">{fmt(h.precio_nuevo, h.moneda)}</td>
                    <td className="pl-4 text-xs text-slate-500">{h.detalle ?? ''}</td>
                  </tr>
                ))}
                {hist.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">Este producto todavía no tiene cambios registrados. Se registran desde que existe la sección Precios; las importaciones de lista anteriores no quedaron en el historial.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
