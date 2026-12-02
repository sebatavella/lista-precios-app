'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useCarrito } from '@/lib/carrito';
import { formatMoney } from '@/lib/utils';
import BotonVolver from '../components/BotonVolver';
import SolicitarCodigo from '../components/SolicitarCodigo';

// --- DATOS ---
const tamanos = [{ id: 'CETOP3', label: 'CETOP 3' }, { id: 'CETOP5', label: 'CETOP 5' }];
const materiales = [{ id: 'AL', label: 'Aluminio' }, { id: 'AC', label: 'Acero' }];
const conexiones = [{ id: 'PAR', label: 'Paralelo' }, { id: 'SER', label: 'Serie' }];
const roscas = [{ id: 'UNF', label: 'UNF' }, { id: 'BSPT', label: 'BSPT' }];

const opcionesBase1 = [
  { id: 'SIN_ALIVIO_INF', label: 'Sin Alivio - Salida Inferior' },
  { id: 'SIN_ALIVIO_LAT', label: 'Sin Alivio - Salida Lateral' },
  { id: 'CON_ALIVIO', label: 'Con Alivio' },
  { id: 'CAV_ALIVIO', label: 'Con Cavidad para Alivio' }
];

const aliviosMulti = [
  { id: 'CON_ALIVIO', label: 'Con Alivio' },
  { id: 'CAV_ALIVIO', label: 'Con Cavidad para Alivio' },
  { id: 'SIN_CAV', label: 'Sin Cavidad para Alivio' }
];

const tiposValvula = [{ id: 'DE', label: 'Doble Efecto' }, { id: 'SE', label: 'Simple Efecto' }];
const accionamientos = [{ id: 'M', label: 'Manual' }, { id: 'E', label: 'Eléctrico' }, { id: 'ME', label: 'Manual-Eléctrico' }];
const voltajes = ['12V', '24V', '110V', '220V'];
const conectores = [{ id: 'DIN', label: 'DIN' }, { id: 'DEUTSCH', label: 'DEUTSCH' }];

const vastagosSE = [{ id: 'PAR_CUZ', label: 'Paralelo/Cruzado' }, { id: 'VENTEO', label: 'Venteo' }];
const vastagosDE = [
  { id: 'PAT', label: 'PaT (Centro a Tanque)' },
  { id: 'CERRADO', label: 'Centro Cerrado' },
  { id: 'ABIERTO', label: 'Centro Abierto' },
  { id: 'AYB_TANQUE', label: 'AyB a Tanque' }
];

const adicionales = [
  { id: 'SIN', label: 'Sin' },
  { id: 'REG_SIMPLE_P', label: 'Base Reg. Presión simple en P' },
  { id: 'REG_DOBLE', label: 'Base Reg. Presión doble' },
  { id: 'REG_SIMPLE_A', label: 'Base Reg. Presión simple en A' },
  { id: 'REG_SIMPLE_B', label: 'Base Reg. Presión simple en B' },
  { id: 'RET_SIMPLE_B', label: 'Base Retención simple en B' },
  { id: 'RET_SIMPLE_A', label: 'Base Retención simple en A' },
  { id: 'RET_DOBLE', label: 'Base Retención doble' },
  { id: 'RESTRICTORA_DOBLE', label: 'Restrictora de caudal doble' },
  { id: 'CONTRABALANCEO', label: 'Base Contrabalanceo' }
];

export default function ConfiguradorCetopPage() {
  const supabase = createClient();
  const router = useRouter();
  const { agregar } = useCarrito();

  const [paso, setPaso] = useState(1);
  const [tamano, setTamano] = useState('');
  const [material, setMaterial] = useState('');
  const [cantEstaciones, setCantEstaciones] = useState(1);
  const [baseDetalle, setBaseDetalle] = useState('');
  const [conexion, setConexion] = useState('');
  const [rosca, setRosca] = useState('');
  const [alivioMulti, setAlivioMulti] = useState('');

  const [valvulas, setValvulas] = useState<any[]>([]);
  const [estacionActual, setEstacionActual] = useState(0);
  const [subPaso, setSubPaso] = useState('tipo');

  const [producto, setProducto] = useState<any>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cantEstaciones > 0) {
      setValvulas(Array.from({ length: cantEstaciones }, () => ({ tipo: '', accionamiento: '', voltaje: '', conector: '', vastago: '', adicional: 'SIN' })));
      setEstacionActual(0);
      setSubPaso('tipo');
    }
  }, [cantEstaciones]);

  const armarCodigo = () => {
    let baseCodigo = `${tamano}-${material}-${cantEstaciones}EST`;
    if (cantEstaciones === 1) baseCodigo += `-${baseDetalle}`;
    else baseCodigo += `-${conexion}-${rosca}-${alivioMulti}`;

    const valvulasStr = valvulas.map(v => {
      let str = `${v.tipo}_${v.accionamiento}`;
      if (v.accionamiento !== 'M') str += `_${v.voltaje}_${v.conector}`;
      str += `_${v.vastago}_${v.adicional}`;
      return str;
    }).join('/');

    return `${baseCodigo}-${valvulasStr}`.toUpperCase();
  };

  const buscarProducto = async () => {
    setBuscando(true); setError(null);
    const codigo = armarCodigo();
    const { data } = await supabase.from('productos').select('*').eq('codigo_configurador', codigo).eq('activo', true).single();

    if (data) setProducto(data);
    else setError(codigo);
    setBuscando(false);
  };

  const handleAgregar = () => {
    if (!producto) return;
    agregar({
      producto_id: producto.id, sku: producto.sku, nombre: producto.nombre,
      moneda: producto.moneda, cantidad: 1, precio_neto: producto.precio_neto,
      iva_pct: producto.iva_pct, imagen_url: producto.imagen_url,
    });
    router.push('/cliente/carrito');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <BotonVolver href="/cliente/configuradores" />

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-brand">Configurador CETOP</h1>
          <p className="text-sm text-slate-500">Armá tu sistema CETOP paso a paso.</p>
        </div>
        <button onClick={() => { setPaso(1); setProducto(null); }} className="text-sm text-slate-500 hover:text-red-500">Reiniciar</button>
      </div>

      {/* PASO 1: Tamaño */}
      {paso === 1 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">1. Tamaño</h2>
          <div className="grid grid-cols-2 gap-3">
            {tamanos.map(t => (
              <button key={t.id} onClick={() => { setTamano(t.id); setPaso(2); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 2: Material */}
      {paso === 2 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">2. Material de la Base</h2>
          <div className="grid grid-cols-2 gap-3">
            {materiales.map(m => (
              <button key={m.id} onClick={() => { setMaterial(m.id); setPaso(3); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 3: Estaciones */}
      {paso === 3 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">3. Cantidad de Estaciones</h2>
          <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
            {Array.from({ length: 8 }, (_, i) => i + 1).map(n => (
              <button key={n} onClick={() => { setCantEstaciones(n); setPaso(4); }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 4: Base */}
      {paso === 4 && (
        <div className="card">
          {cantEstaciones === 1 ? (
            <>
              <h2 className="text-lg font-semibold mb-4">4. Opciones de Base (1 Estación)</h2>
              <div className="grid grid-cols-2 gap-3">
                {opcionesBase1.map(o => (
                  <button key={o.id} onClick={() => { setBaseDetalle(o.id); setPaso(5); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-left font-semibold">
                    {o.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold mb-4">4. Detalles de la Base</h2>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-slate-500 mb-2 block">Conexión</label>
                  <div className="grid grid-cols-2 gap-3">
                    {conexiones.map(c => (
                      <button key={c.id} onClick={() => setConexion(c.id)} className={`p-3 rounded-lg border-2 ${conexion === c.id ? 'border-brand bg-blue-50' : 'border-slate-200'}`}>{c.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-500 mb-2 block">Rosca</label>
                  <div className="grid grid-cols-2 gap-3">
                    {roscas.map(r => (
                      <button key={r.id} onClick={() => setRosca(r.id)} className={`p-3 rounded-lg border-2 ${rosca === r.id ? 'border-brand bg-blue-50' : 'border-slate-200'}`}>{r.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-500 mb-2 block">Alivio</label>
                  <div className="grid grid-cols-3 gap-3">
                    {aliviosMulti.map(a => (
                      <button key={a.id} onClick={() => setAlivioMulti(a.id)} className={`p-3 rounded-lg border-2 ${alivioMulti === a.id ? 'border-brand bg-blue-50' : 'border-slate-200'}`}>{a.label}</button>
                    ))}
                  </div>
                </div>
                <button onClick={() => setPaso(5)} disabled={!conexion || !rosca || !alivioMulti} className="btn-primary w-full mt-4">Continuar a las Válvulas</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* PASO 5: Válvulas */}
      {paso === 5 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">5. Configurando Estación {estacionActual + 1} de {cantEstaciones}</h2>

          {subPaso === 'tipo' && (
            <div className="grid grid-cols-2 gap-3">
              {tiposValvula.map(t => (
                <button key={t.id} onClick={() => {
                  const n = [...valvulas]; n[estacionActual].tipo = t.id; setValvulas(n); setSubPaso('accionamiento');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand font-semibold">{t.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'accionamiento' && (
            <div className="grid grid-cols-3 gap-3">
              {accionamientos.map(a => (
                <button key={a.id} onClick={() => {
                  const n = [...valvulas]; n[estacionActual].accionamiento = a.id; setValvulas(n);
                  if (a.id === 'M') setSubPaso('vastago'); else setSubPaso('voltaje');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand font-semibold">{a.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'voltaje' && (
            <div className="grid grid-cols-4 gap-3">
              {voltajes.map(v => (
                <button key={v} onClick={() => {
                  const n = [...valvulas]; n[estacionActual].voltaje = v; setValvulas(n); setSubPaso('conector');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand font-semibold">{v}</button>
              ))}
            </div>
          )}

          {subPaso === 'conector' && (
            <div className="grid grid-cols-2 gap-3">
              {conectores.map(c => (
                <button key={c.id} onClick={() => {
                  const n = [...valvulas]; n[estacionActual].conector = c.id; setValvulas(n); setSubPaso('vastago');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand font-semibold">{c.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'vastago' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(valvulas[estacionActual].tipo === 'SE' ? vastagosSE : vastagosDE).map(v => (
                <button key={v.id} onClick={() => {
                  const n = [...valvulas]; n[estacionActual].vastago = v.id; setValvulas(n); setSubPaso('adicional');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand font-semibold">{v.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'adicional' && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {adicionales.map(a => (
                <button key={a.id} onClick={() => {
                  const n = [...valvulas]; n[estacionActual].adicional = a.id; setValvulas(n);
                  if (estacionActual < cantEstaciones - 1) {
                    setEstacionActual(estacionActual + 1); setSubPaso('tipo');
                  } else {
                    setPaso(6);
                  }
                }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-left text-sm font-semibold">{a.label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PASO 6: Resultado */}
      {paso === 6 && (
        <div className="card text-center space-y-4 bg-slate-50">
          <h2 className="text-lg font-semibold">Código Armado:</h2>
          <div className="text-lg font-mono bg-white p-3 rounded border text-brand font-bold break-all">{armarCodigo()}</div>
          <button onClick={buscarProducto} disabled={buscando} className="btn-primary w-full py-3">
            {buscando ? 'Buscando...' : 'Buscar Precio y Disponibilidad'}
          </button>
          {error && <SolicitarCodigo configurador="cetop" codigo={error} />}
        </div>
      )}

      {/* Producto Encontrado */}
      {producto && (
        <div className="card border-green-200 bg-green-50">
          <div className="flex justify-between items-center bg-white p-4 rounded border border-green-100">
            <div>
              <div className="text-xs font-mono text-slate-500">{producto.sku}</div>
              <div className="font-semibold text-lg">{producto.nombre}</div>
              <div className="text-sm text-slate-500 mt-1">Config: {producto.codigo_configurador}</div>
            </div>
            <div className="text-2xl font-bold text-brand">{formatMoney(producto.precio_neto, producto.moneda)}</div>
          </div>
          <button onClick={handleAgregar} className="btn-primary w-full mt-4 py-3">Agregar al Carrito</button>
        </div>
      )}
    </div>
  );
}