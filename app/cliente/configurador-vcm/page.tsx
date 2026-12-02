'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useCarrito } from '@/lib/carrito';
import { formatMoney } from '@/lib/utils';
import BotonVolver from '../components/BotonVolver';
import SolicitarCodigo from '../components/SolicitarCodigo';

const modelos = [
  { id: 'VCM60', label: 'VCM 60' },
  { id: 'VCM120', label: 'VCM 120' }
];

const tapasEntrada = [
  { id: 'STD_AL', label: 'Std con Alivio' },
  { id: 'SIN_AL', label: 'Sin Alivio' },
  { id: 'MAS_S3', label: 'Massey sin 3 puntos' },
  { id: 'MAS_3P', label: 'Massey con 3 puntos' }
];

const tapasSalida = [
  { id: 'STD', label: 'Standard' },
  { id: 'CC', label: 'Centro Cerrado' },
  { id: 'SER', label: 'Salida en Serie' },
  { id: 'MAS', label: 'Tipo Massey' }
];

const accionamientosVCM60 = [
  { id: 'M1', label: 'Manual - Serie 1' },
  { id: 'M2', label: 'Manual - Serie 2' },
  { id: 'M1I', label: 'Manual - Serie 1 Invertida' },
  { id: 'M2I', label: 'Manual - Serie 2 Invertida' },
  { id: 'N', label: 'Neumático' },
  { id: 'MN', label: 'Manual-Neumático' },
  { id: 'J', label: 'Joystick' },
  { id: 'HG', label: 'Hidrogrúa' }
];

const accionamientosVCM120 = [
  { id: 'M', label: 'Manual - Standard' },
  { id: 'MP', label: 'Manual - Pauny' },
  { id: 'MI', label: 'Manual - Standard Invertida' },
  { id: 'MPI', label: 'Manual - Pauny Invertida' },
  { id: 'N', label: 'Neumático' },
  { id: 'MN', label: 'Manual-Neumático' },
  { id: 'J', label: 'Joystick' },
  { id: 'HG', label: 'Hidrogrúa' }
];

const tiposCuerpo = [
  { id: 'BAJ', label: 'Cuerpo Bajo' },
  { id: 'AA', label: 'Alto para Alivio' },
  { id: 'AR', label: 'Alto para Retención' }
];

const detallesAlivio = [
  { id: '2A', label: '2 Alivios' },
  { id: '1A1T', label: '1 Alivio + Tapón' },
  { id: '2T', label: '2 Tapones' }
];

const detallesRetencion = [
  { id: 'RAB', label: 'Retención AyB' },
  { id: 'RA', label: 'Retención A' },
  { id: 'RB', label: 'Retención B' }
];

const vastagos = [
  { id: 'AT', label: 'AyB a T (Std)' },
  { id: 'CC', label: 'Centro Cerrado' },
  { id: 'CA', label: 'Centro Abierto' },
  { id: 'SE', label: 'Simple Efecto' },
  { id: 'HG', label: 'Hidrogrúa' }
];

const centrados = [
  { id: 'RES', label: 'Resorte (Std)' },
  { id: 'RAB', label: 'Retenido AyB' },
  { id: 'RABR', label: 'Retenido A, resorte B' },
  { id: 'RBRA', label: 'Retenido B, resorte A' },
  { id: 'RATB', label: 'Retenido A, tope B' },
  { id: 'RBTA', label: 'Retenido B, tope A' },
  { id: 'RD', label: 'Regulador Descenso' },
  { id: 'HG', label: 'Hidrogrúa' },
  { id: 'N', label: 'Neumático' }
];

export default function ConfiguradorVcmPage() {
  const supabase = createClient();
  const router = useRouter();
  const { agregar } = useCarrito();

  const [paso, setPaso] = useState(1);
  const [modelo, setModelo] = useState('');
  const [tapaEntrada, setTapaEntrada] = useState('');
  const [tapaSalida, setTapaSalida] = useState('');
  const [cantCuerpos, setCantCuerpos] = useState(1);

  const [cuerposConfig, setCuerposConfig] = useState<any[]>([]);
  const [cuerpoActual, setCuerpoActual] = useState(0);
  const [subPaso, setSubPaso] = useState('accionamiento');

  const [producto, setProducto] = useState<any>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cantCuerpos > 0) {
      setCuerposConfig(Array.from({ length: cantCuerpos }, () => ({ accionamiento: '', tipoCuerpo: '', detalle: '', vastago: '', centrado: '' })));
      setCuerpoActual(0);
      setSubPaso('accionamiento');
    }
  }, [cantCuerpos]);

  const getAccionamientos = () => modelo === 'VCM60' ? accionamientosVCM60 : accionamientosVCM120;

  const armarCodigo = () => {
    const cuerposStr = cuerposConfig.map(c => {
      let str = `${c.accionamiento}_${c.tipoCuerpo}`;
      if (c.detalle) str += `_${c.detalle}`;
      str += `_${c.vastago}_${c.centrado}`;
      return str;
    }).join('/');
    return `${modelo}-${tapaEntrada}-${tapaSalida}-${cantCuerpos}S-${cuerposStr}`.toUpperCase();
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
          <h1 className="text-2xl font-bold text-brand">Configurador VCM</h1>
          <p className="text-sm text-slate-500">Armá tu válvula modular paso a paso.</p>
        </div>
        <button onClick={() => { setPaso(1); setProducto(null); }} className="text-sm text-slate-500 hover:text-red-500">Reiniciar</button>
      </div>

      {paso === 1 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">1. Elegí el Modelo</h2>
          <div className="grid grid-cols-2 gap-3">
            {modelos.map(m => (
              <button key={m.id} onClick={() => { setModelo(m.id); setPaso(2); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {paso === 2 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">2. Tapa de Entrada</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tapasEntrada.map(t => (
              <button key={t.id} onClick={() => { setTapaEntrada(t.id); setPaso(3); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-left font-semibold">
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {paso === 3 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">3. Tapa de Salida</h2>
          <div className="grid grid-cols-2 gap-3">
            {tapasSalida.map(t => (
              <button key={t.id} onClick={() => { setTapaSalida(t.id); setPaso(4); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {paso === 4 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">4. Cantidad de Cuerpos</h2>
          <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
            {Array.from({ length: 8 }, (_, i) => i + 1).map(n => (
              <button key={n} onClick={() => { setCantCuerpos(n); setPaso(5); }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {paso === 5 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">5. Configurando Cuerpo {cuerpoActual + 1} de {cantCuerpos}</h2>

          {subPaso === 'accionamiento' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {getAccionamientos().map(a => (
                <button key={a.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].accionamiento = a.id; setCuerposConfig(n); setSubPaso('tipoCuerpo');
                }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-left text-sm font-semibold">{a.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'tipoCuerpo' && (
            <div className="grid grid-cols-3 gap-3">
              {tiposCuerpo.map(t => (
                <button key={t.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].tipoCuerpo = t.id; setCuerposConfig(n);
                  if (t.id === 'AA') setSubPaso('detalleAlivio');
                  else if (t.id === 'AR') setSubPaso('detalleRetencion');
                  else setSubPaso('vastago');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">{t.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'detalleAlivio' && (
            <div className="grid grid-cols-3 gap-3">
              {detallesAlivio.map(d => (
                <button key={d.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].detalle = d.id; setCuerposConfig(n); setSubPaso('vastago');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">{d.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'detalleRetencion' && (
            <div className="grid grid-cols-3 gap-3">
              {detallesRetencion.map(d => (
                <button key={d.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].detalle = d.id; setCuerposConfig(n); setSubPaso('vastago');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">{d.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'vastago' && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {vastagos.map(v => (
                <button key={v.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].vastago = v.id; setCuerposConfig(n); setSubPaso('centrado');
                }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-left text-sm font-semibold">{v.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'centrado' && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {centrados.map(c => (
                <button key={c.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].centrado = c.id; setCuerposConfig(n);
                  if (cuerpoActual < cantCuerpos - 1) {
                    setCuerpoActual(cuerpoActual + 1); setSubPaso('accionamiento');
                  } else {
                    setPaso(6);
                  }
                }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-left text-sm font-semibold">{c.label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {paso === 6 && (
        <div className="card text-center space-y-4 bg-slate-50">
          <h2 className="text-lg font-semibold">Código Armado:</h2>
          <div className="text-lg font-mono bg-white p-3 rounded border text-brand font-bold break-all">{armarCodigo()}</div>
          <button onClick={buscarProducto} disabled={buscando} className="btn-primary w-full py-3">
            {buscando ? 'Buscando...' : 'Buscar Precio y Disponibilidad'}
          </button>
          {error && <SolicitarCodigo configurador="vcm" codigo={error} />}
        </div>
      )}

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