import { formatMoney, etiquetaPrecioLista } from '@/lib/utils';
import AgregarCarritoBoton from './AgregarCarritoBoton';
import ConsultarWhatsAppBoton from './ConsultarWhatsAppBoton';
import Image from 'next/image';
import FavoritoBoton from './FavoritoBoton';
import Link from 'next/link';

type Props = {
  productos: any[];
};

export default function GrillaProductos({ productos }: Props) {
  if (productos.length === 0) {
    return <div className="text-center py-10 text-slate-500">No se encontraron productos.</div>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {productos.map(p => {
        const precioNeto = p.precio_neto;
        const esBomba =
          p.categoria_nombre === 'Bombas' ||
          p.categoria_id === 'ID_DE_LA_CATEGORIA_BOMBAS'; // fallback por ID si algún día lo reemplazás

        return (
          <div key={p.id} className="card flex flex-col hover:shadow-md transition-shadow">
            {/* Imagen grande */}
            <div className="relative w-full h-40 bg-white rounded-t-md flex items-center justify-center overflow-hidden border-b border-slate-100 mb-3">
              {p.imagen_url ? (
                <Image src={p.imagen_url} alt={p.nombre} width={300} height={200} className="object-contain w-full h-full p-2" />
              ) : (
                <Image src="/logo-hydrom.png" alt="Hydrom" width={160} height={60} className="object-contain w-2/5 h-auto opacity-40" />
              )}
              <FavoritoBoton productoId={p.id} />
              {p.imagen_url && p.imagen_generica && (
                <span className="absolute bottom-1 left-1 right-1 text-center text-[10px] leading-tight text-slate-500 bg-white/80 rounded px-1 py-0.5">
                  Imagen ilustrativa genérica
                </span>
              )}
            </div>

            {/* Contenido */}
            <div className="flex-1 flex flex-col justify-between p-1">
              <div>
                <div className="flex justify-between items-start mb-1">
                  <span className="text-xs font-mono text-slate-500">{p.sku}</span>
                  {p.origen && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-semibold ${
                      p.origen === 'Nacional' ? 'bg-blue-100 text-blue-700' : 
                      p.origen === 'Importado' ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {p.origen}
                    </span>
                  )}
                </div>
                <h3 className="font-semibold text-sm text-slate-800 line-clamp-2 leading-tight" title={p.nombre}>
                  {p.nombre}
                </h3>
                {p.tipo && <div className="text-xs text-brand mt-1">Tipo: {p.tipo}</div>}
              </div>

              <div className="mt-4 flex items-end justify-between">
                {precioNeto !== null ? (
                  <div>
                    <div className="text-lg font-bold text-slate-900">{formatMoney(precioNeto, p.moneda)}</div>
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider">{etiquetaPrecioLista(p)}</div>
                  </div>
                ) : (
                  <div className="text-sm font-medium text-amber-600">Consultar precio</div>
                )}

                {precioNeto !== null ? (
                  esBomba ? (
                    <Link href="/cliente/configurador-bombas" className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900">
                      🛠️ Configurar
                    </Link>
                  ) : (
                    <AgregarCarritoBoton producto={p} />
                  )
                ) : (
                  <ConsultarWhatsAppBoton producto={p} />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}