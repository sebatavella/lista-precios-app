import Link from 'next/link';
import { ESTADOS_DOCS, type FiltrosDocs } from '@/lib/filtroDocs';

// Formulario GET de filtros para los listados de pedidos y cotizaciones
export default function FiltrosDocumentos({ ruta, valores }: { ruta: string; valores: FiltrosDocs }) {
  return (
    <form action={ruta} className="card grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
      <div className="col-span-2 md:col-span-1">
        <label className="text-xs font-medium text-slate-500">Buscar (N° o cliente)</label>
        <input name="q" defaultValue={valores.q ?? ''} placeholder="Ej: 123 o nombre" className="input text-sm" />
      </div>
      <div>
        <label className="text-xs font-medium text-slate-500">Estado</label>
        <select name="estado" defaultValue={valores.estado ?? ''} className="input text-sm">
          {ESTADOS_DOCS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div>
        <label className="text-xs font-medium text-slate-500">Desde</label>
        <input name="desde" type="date" defaultValue={valores.desde ?? ''} className="input text-sm" />
      </div>
      <div>
        <label className="text-xs font-medium text-slate-500">Hasta</label>
        <input name="hasta" type="date" defaultValue={valores.hasta ?? ''} className="input text-sm" />
      </div>
      <div className="col-span-2 md:col-span-1 flex gap-2">
        <button type="submit" className="btn-primary w-full">Filtrar</button>
        <Link href={ruta} className="btn-ghost">Limpiar</Link>
      </div>
    </form>
  );
}
