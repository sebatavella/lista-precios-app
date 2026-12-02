'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useCarrito } from '@/lib/carrito';
import { formatMoney } from '@/lib/utils';
import BotonVolver from '../components/BotonVolver';
import SolicitarCodigo from '../components/SolicitarCodigo';
import { VCE40, codigoVCE } from '@/lib/codificador';

// Las opciones y el armado del código viven en lib/codificador.ts (misma fuente que el Codificador del panel)
const tapasEntrada = VCE40.tapas;
const tiposComando = VCE40.comandos;
const voltajes = VCE40.voltajes;
const tiposCuerpo = VCE40.cuerpos;
const adicionales = VCE40.adicionales;

export default function ConfiguradorVcePage() {
  const supabase = createClient();
  const router = useRouter();
  const { agregar } = useCarrito();

  const [paso, setPaso] = useState(1);
  const [tapaEntrada, setTapaEntrada] = useState('');
  const [cantCuerpos, setCantCuerpos] = useState(1);
  const [tipoComando, setTipoComando] = useState('');
  const [voltaje, setVoltaje] = useState('');
  
  const [cuerposConfig, setCuerposConfig] = useState<any[]>([]);
  const [cuerpoActual, setCuerpoActual] = useState(0);
  const [subPaso, setSubPaso] = useState('tipo');

  const [producto, setProducto] = useState<any>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cantCuerpos > 0) {
      setCuerposConfig(Array.from({ length: cantCuerpos }, () => ({ tipo: '', adicional: 'SIN' })));
      setCuerpoActual(0);
      setSubPaso('tipo');
    }
  }, [cantCuerpos]);

  const armarCodigo = () => codigoVCE({ tapa: tapaEntrada, comando: tipoComando, voltaje, cuerpos: cuerposConfig });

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
          <h1 className="text-2xl font-bold text-brand">Configurador VCE</h1>
          <p className="text-sm text-slate-500">Armá tu válvula modular eléctrica paso a paso.</p>
        </div>
        <button onClick={() => { setPaso(1); setProducto(null); }} className="text-sm text-slate-500 hover:text-red-500">Reiniciar</button>
      </div>

      {/* PASO 1: Tapa de Entrada */}
      {paso === 1 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">1. Tapa de Entrada</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tapasEntrada.map(t => (
              <button key={t.id} onClick={() => { setTapaEntrada(t.id); setPaso(2); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-left font-semibold">
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 2: Tapa de Salida (Fija) */}
      {paso === 2 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">2. Tapa de Salida</h2>
          <p className="text-sm text-slate-500 mb-4">La tapa de salida es estándar.</p>
          <button onClick={() => setPaso(3)} className="btn-primary w-full py-3">Continuar con Tapa Standard</button>
        </div>
      )}

      {/* PASO 3: Cantidad de Cuerpos */}
      {paso === 3 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">3. Cantidad de Cuerpos</h2>
          <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
            {Array.from({ length: VCE40.maxCuerpos }, (_, i) => i + 1).map(n => (
              <button key={n} onClick={() => { setCantCuerpos(n); setPaso(4); }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 4: Tipo de Comando */}
      {paso === 4 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">4. Tipo de Comando</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {tiposComando.map(t => (
              <button key={t.id} onClick={() => { 
                setTipoComando(t.id);
                if (!t.volt) { setVoltaje(''); setPaso(6); } else setPaso(5);
              }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 5: Voltaje */}
      {paso === 5 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">5. Voltaje</h2>
          <div className="grid grid-cols-3 gap-3">
            {voltajes.map(v => (
              <button key={v} onClick={() => { setVoltaje(v); setPaso(6); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">
                {v}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 6: Configuración por Cuerpo */}
      {paso === 6 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">6. Configurando Cuerpo {cuerpoActual + 1} de {cantCuerpos}</h2>

          {subPaso === 'tipo' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {tiposCuerpo.map(t => (
                <button key={t.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].tipo = t.id; setCuerposConfig(n); setSubPaso('adicional');
                }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">{t.label}</button>
              ))}
            </div>
          )}

          {subPaso === 'adicional' && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {adicionales.map(a => (
                <button key={a.id} onClick={() => {
                  const n = [...cuerposConfig]; n[cuerpoActual].adicional = a.id; setCuerposConfig(n);
                  if (cuerpoActual < cantCuerpos - 1) {
                    setCuerpoActual(cuerpoActual + 1); setSubPaso('tipo');
                  } else {
                    setPaso(7);
                  }
                }} className="p-3 rounded-lg border-2 border-slate-200 hover:border-brand text-left text-sm font-semibold">{a.label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PASO 7: Resultado */}
      {paso === 7 && (
        <div className="card text-center space-y-4 bg-slate-50">
          <h2 className="text-lg font-semibold">Código Armado:</h2>
          <div className="text-lg font-mono bg-white p-3 rounded border text-brand font-bold break-all">{armarCodigo()}</div>
          <button onClick={buscarProducto} disabled={buscando} className="btn-primary w-full py-3">
            {buscando ? 'Buscando...' : 'Buscar Precio y Disponibilidad'}
          </button>
          {error && <SolicitarCodigo configurador="vce" codigo={error} />}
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