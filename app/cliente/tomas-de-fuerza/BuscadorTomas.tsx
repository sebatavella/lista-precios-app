'use client';
import { useMemo, useState } from 'react';
import { formatMoney, etiquetaPrecioLista } from '@/lib/utils';
import AgregarCarritoBoton from '../components/AgregarCarritoBoton';
import ConsultarWhatsAppBoton from '../components/ConsultarWhatsAppBoton';

type Reg = {
  id: string; veh_marca: string | null; veh_modelo: string | null; caja_marca: string | null; caja_modelo: string | null;
  toma_linea: string | null; toma_aplic: string | null; cod_nir: string | null; cod_alternativa: string | null;
  sku: string | null; cod_m: string | null; observaciones: string | null;
};
const MAX = 200;
const ordenar = (a: string, b: string) => a.localeCompare(b, 'es');

function Chip({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(valor); setOk(true); setTimeout(() => setOk(false), 1500); } catch {} }}
      title="Tocar para copiar"
      className={`text-xs rounded-md border px-2 py-1 ${ok ? 'bg-green-600 text-white border-green-600' : 'bg-slate-50 border-slate-200 hover:border-brand'}`}>
      {ok ? '¡COPIADO!' : <><b className="text-[10px] uppercase text-slate-500 mr-1">{etiqueta}</b>{valor}</>}
    </button>
  );
}

export default function BuscadorTomas({ registros, productos, mostrarNir }: { registros: Reg[]; productos: any[]; mostrarNir: boolean }) {
  const [modo, setModo] = useState<'vehiculo' | 'caja'>('vehiculo');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [libre, setLibre] = useState(false);
  const [texto, setTexto] = useState('');
  const porSku = useMemo(() => new Map(productos.map(p => [p.sku, p])), [productos]);

  const kMarca = modo === 'vehiculo' ? 'veh_marca' : 'caja_marca';
  const kModelo = modo === 'vehiculo' ? 'veh_modelo' : 'caja_modelo';
  const marcas = useMemo(() => Array.from(new Set(registros.map(r => r[kMarca]).filter(Boolean) as string[])).sort(ordenar), [registros, kMarca]);
  const modelos = useMemo(() => marca
    ? Array.from(new Set(registros.filter(r => r[kMarca] === marca).map(r => r[kModelo]).filter(Boolean) as string[])).sort(ordenar) : [], [registros, marca, kMarca, kModelo]);

  const filas = useMemo(() => {
    if (libre) {
      const t = texto.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (!t.length) return null;
      return registros.filter(r => {
        const hay = [r.veh_marca, r.veh_modelo, r.caja_marca, r.caja_modelo, r.toma_linea, r.toma_aplic, mostrarNir ? r.cod_nir : '', r.cod_alternativa, r.sku, r.sku?.replace(/\./g, ''), r.cod_m, r.observaciones].join(' ').toLowerCase();
        return t.every(x => hay.includes(x));
      });
    }
    if (!marca) return null;
    return registros.filter(r => r[kMarca] === marca && (!modelo || r[kModelo] === modelo));
  }, [libre, texto, marca, modelo, registros, kMarca, kModelo, mostrarNir]);

  const cambiarModo = (m: 'vehiculo' | 'caja') => { setModo(m); setMarca(''); setModelo(''); };

  return (
    <div className="space-y-4">
      <div className="card space-y-4">
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {(['vehiculo', 'caja'] as const).map(m => (
            <button key={m} onClick={() => cambiarModo(m)}
              className={`flex-1 py-2 rounded-md text-sm font-semibold ${modo === m ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
              {m === 'vehiculo' ? 'Por vehículo' : 'Por caja'}
            </button>))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-xs font-semibold uppercase text-slate-500">{modo === 'vehiculo' ? 'Marca del vehículo' : 'Marca de la caja'}
            <select value={marca} onChange={e => { setMarca(e.target.value); setModelo(''); }} className="input mt-1 w-full normal-case text-base font-normal text-slate-900">
              <option value="">Seleccionar marca...</option>
              {marcas.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold uppercase text-slate-500">{modo === 'vehiculo' ? 'Modelo' : 'Modelo de caja'}
            <select value={modelo} onChange={e => setModelo(e.target.value)} disabled={!marca} className="input mt-1 w-full normal-case text-base font-normal text-slate-900 disabled:opacity-50">
              <option value="">{marca ? `Todos los modelos (${modelos.length})` : 'Elegí una marca primero'}</option>
              {modelos.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        </div>
      </div>

      <button onClick={() => { setLibre(l => !l); setTexto(''); }} className="text-sm text-brand block ml-auto">
        {libre ? 'Ocultar búsqueda por texto ▴' : '¿Preferís buscar por texto libre? ▾'}
      </button>
      {libre && (
        <div className="card">
          <label className="block text-xs font-semibold uppercase text-slate-500">Buscar (marca, modelo, caja, código...)
            <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="ej: scania, eaton fs, 18.121.120.034..." className="input mt-1 w-full normal-case text-base font-normal text-slate-900" />
          </label>
        </div>
      )}

      {filas && (
        <p className="text-sm text-slate-500">
          {filas.length === 0 ? '' : filas.length > MAX ? `Mostrando los primeros ${MAX} de ${filas.length} resultados. Refiná tu búsqueda para ver menos.` : filas.length === 1 ? '1 resultado' : `${filas.length} resultados`}
        </p>
      )}
      {filas && filas.length === 0 && <div className="card text-center text-slate-400 py-8">No se encontraron coincidencias.</div>}

      <div className="space-y-3">
        {(filas ?? []).slice(0, MAX).map(r => {
          const p: any = r.sku ? porSku.get(r.sku) : null;
          const toma = [r.toma_linea, r.toma_aplic].filter(Boolean).join(' · ');
          const hayCodigos = (mostrarNir && r.cod_nir) || r.cod_alternativa || r.sku || r.cod_m;
          return (
            <div key={r.id} className="card">
              <div className="flex justify-between items-start gap-3 flex-wrap">
                <div>
                  <div className="text-xs text-slate-500">{r.veh_marca} {r.veh_modelo}</div>
                  <div className="font-bold">{r.caja_marca} {r.caja_modelo}</div>
                </div>
                {toma && <span className="text-xs bg-orange-50 text-orange-700 px-2.5 py-1 rounded-full font-semibold whitespace-nowrap">Toma {toma}</span>}
              </div>
              {hayCodigos ? (
                <div className="flex flex-wrap gap-2 mt-3">
                  {mostrarNir && r.cod_nir && <Chip etiqueta="NIR" valor={r.cod_nir} />}
                  {r.cod_alternativa && <Chip etiqueta="Alternativa" valor={r.cod_alternativa} />}
                  {r.sku && <Chip etiqueta="Hydrom" valor={r.sku} />}
                  {r.cod_m && <Chip etiqueta="Código M" valor={r.cod_m} />}
                </div>
              ) : <div className="text-xs italic text-slate-400 mt-2">Sin códigos cargados: consultanos por este modelo.</div>}
              {r.observaciones && <div className="mt-3 text-sm bg-orange-50 border-l-4 border-orange-400 px-3 py-2 rounded-r">{r.observaciones}</div>}
              {p && (
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-end justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-xs text-slate-500 line-clamp-1" title={p.nombre}>{p.nombre}</div>
                    {p.precio_neto !== null
                      ? <><div className="text-lg font-bold">{formatMoney(p.precio_neto, p.moneda)}</div><div className="text-[10px] text-slate-400 uppercase tracking-wider">{etiquetaPrecioLista(p)}</div></>
                      : <div className="text-sm font-medium text-amber-600">Consultar precio</div>}
                  </div>
                  {p.precio_neto !== null ? <AgregarCarritoBoton producto={p} /> : <ConsultarWhatsAppBoton producto={p} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
