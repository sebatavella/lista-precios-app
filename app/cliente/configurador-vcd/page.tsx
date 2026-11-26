'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useCarrito } from '@/lib/carrito';
import { formatMoney } from '@/lib/utils';
import BotonVolver from '../components/BotonVolver';

// --- DEFINICIÓN DE DATOS Y CÓDIGOS CORTOS ---
const modelos = [
  { id: 'VCD40', label: 'VCD 40' },
  { id: 'VCD50', label: 'VCD 50' },
  { id: 'VCD80S2', label: 'VCD 80 (Serie 2)' },
  { id: 'VCD80S3', label: 'VCD 80 (Serie 3)' },
];

const controles: Record<string, { id: string, code: string, label: string }[]> = {
  VCD40: [
    { id: 'M', code: 'M', label: 'Manual' },
    { id: 'E', code: 'E', label: 'Eléctrica' },
    { id: 'EH', code: 'EH', label: 'Electrohidráulica' },
    { id: 'J', code: 'J', label: 'Joystick (2 secc.)' },
    { id: 'C', code: 'C', label: 'Cable a distancia' },
    { id: 'JC', code: 'JC', label: 'Joystick c/cable (2 secc.)' },
    { id: 'EN', code: 'EN', label: 'Electroneumática' },
  ],
  VCD50: [
    { id: 'M', code: 'M', label: 'Manual - Palanca Recta' },
    { id: 'MC', code: 'MC', label: 'Manual - Palanca Curva' },
    { id: 'MI', code: 'MI', label: 'Manual - Recta Invertida' },
    { id: 'MCI', code: 'MCI', label: 'Manual - Curva Invertida' },
  ],
  VCD80S2: [
    { id: 'M', code: 'M', label: 'Manual - Palanca Recta' },
    { id: 'MC', code: 'MC', label: 'Manual - Palanca Curva' },
    { id: 'MI', code: 'MI', label: 'Manual - Recta Invertida' },
    { id: 'MCI', code: 'MCI', label: 'Manual - Curva Invertida' },
    { id: 'N', code: 'N', label: 'Neumática' },
    { id: 'MN', code: 'MN', label: 'Manual Neumática' },
  ],
  VCD80S3: [
    { id: 'M', code: 'M', label: 'Manual' },
    { id: 'E', code: 'E', label: 'Eléctrica' },
    { id: 'EH', code: 'EH', label: 'Electrohidráulica' },
    { id: 'J', code: 'J', label: 'Joystick (2 secc.)' },
    { id: 'C', code: 'C', label: 'Cable a distancia' },
    { id: 'JC', code: 'JC', label: 'Joystick c/cable (2 secc.)' },
    { id: 'EN', code: 'EN', label: 'Electroneumática' },
  ]
};

const vastagos: Record<string, { id: string, code: string, label: string }[]> = {
  VCD50_S2: [
    { id: 'ST', code: 'ST', label: 'Standard (AyB a tanque)' },
    { id: 'CA', code: 'CA', label: 'Centro Abierto (Vástago motor)' },
    { id: 'CC', code: 'CC', label: 'Centro Cerrado' },
    { id: 'SEA', code: 'SEA', label: 'Simple Efecto en A' },
    { id: 'SEB', code: 'SEB', label: 'Simple Efecto en B' },
  ],
  VCD40_S3: [
    { id: 'ST', code: 'ST', label: 'Standard (AyB a tanque)' },
    { id: 'CA', code: 'CA', label: 'Centro Abierto (Vástago motor)' },
    { id: 'CC', code: 'CC', label: 'Centro Cerrado' },
    { id: 'SEA', code: 'SEA', label: 'Simple Efecto en A' },
    { id: 'SEB', code: 'SEB', label: 'Simple Efecto en B' },
    { id: 'FL', code: 'FL', label: 'Flotante' },
  ]
};

const centrados: Record<string, { id: string, code: string, label: string }[]> = {
  VCD40_S3: [
    { id: 'ST', code: 'ST', label: 'Standard (Centrado con resorte)' },
    { id: 'RAB', code: 'RAB', label: 'Retenida en A y B' },
    { id: 'RA', code: 'RA', label: 'Retenida en A' },
    { id: 'RB', code: 'RB', label: 'Retenida en B' },
    { id: 'RABR', code: 'RABR', label: 'Retenida en A y B c/resorte' },
    { id: 'FL', code: 'FL', label: 'Flotante' },
  ],
  VCD50_S2: [
    { id: 'ST', code: 'ST', label: 'Standard' },
    { id: 'RAB', code: 'RAB', label: 'Retenida en A y B' },
    { id: 'RA', code: 'RA', label: 'Retenida en A' },
    { id: 'RB', code: 'RB', label: 'Retenida en B' },
    { id: 'RD', code: 'RD', label: 'Regulador de Descenso' },
  ]
};

export default function ConfiguradorVcdPage() {
  const supabase = createClient();
  const router = useRouter();
  const { agregar } = useCarrito();

  const [paso, setPaso] = useState(1);
  const [modelo, setModelo] = useState('');
  const [cantSecciones, setCantSecciones] = useState(1);
  const [secciones, setSecciones] = useState<any[]>([]);
  const [salida, setSalida] = useState('STD');
  
  const [seccionActual, setSeccionActual] = useState(0);
  const [subPaso, setSubPaso] = useState('control');

  const [producto, setProducto] = useState<any>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (modelo && cantSecciones > 0) {
      setSecciones(Array(cantSecciones).fill({ control: '', vastago: '', centrado: '' }));
    }
  }, [modelo, cantSecciones]);

  const getControles = () => controles[modelo] || [];
  const getVastagos = () => (modelo === 'VCD40' || modelo === 'VCD80S3') ? vastagos.VCD40_S3 : vastagos.VCD50_S2;
  const getCentrados = () => (modelo === 'VCD40' || modelo === 'VCD80S3') ? centrados.VCD40_S3 : centrados.VCD50_S2;

  const armarCodigo = () => {
    const seccionesCodigo = secciones.map(s => `${s.control}_${s.vastago}_${s.centrado}`).join('/');
    return `${modelo}-${cantSecciones}S-${seccionesCodigo}-${salida}`.toUpperCase();
  };

  const buscarProducto = async () => {
    setBuscando(true); setError(null);
    const codigo = armarCodigo();
    const { data } = await supabase.from('productos').select('*').eq('codigo_configurador', codigo).eq('activo', true).single();

    if (data) setProducto(data);
    else setError(`La combinación "${codigo}" no se encuentra en la lista de precios.`);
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

  const OpcionBoton = ({ op, isSelected, onClick }: { op: any, isSelected: boolean, onClick: () => void }) => (
    <button
      onClick={onClick}
      className={`p-4 rounded-lg border-2 text-left transition-all ${
        isSelected ? 'border-brand bg-blue-50' : 'border-slate-200 hover:border-blue-300'
      }`}
    >
      <div className="font-semibold text-sm">{op.code}</div>
      <div className="text-xs text-slate-600">{op.label}</div>
    </button>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <BotonVolver href="/cliente/configuradores" />

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-brand">Configurador de Válvulas VCD</h1>
          <p className="text-sm text-slate-500">Armá tu válvula paso a paso.</p>
        </div>
        <button onClick={() => { setPaso(1); setModelo(''); setProducto(null); }} className="text-sm text-slate-500 hover:text-red-500">Reiniciar</button>
      </div>

      {/* PASO 1: Modelo */}
      {paso === 1 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">1. Elegí el Modelo</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {modelos.map(m => (
              <button
                key={m.id}
                onClick={() => { setModelo(m.id); setPaso(2); }}
                className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold"
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PASO 2: Cantidad de Secciones */}
      {paso === 2 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">2. Cantidad de Secciones</h2>
          <div className="grid grid-cols-3 md:grid-cols-7 gap-3">
            {[1, 2, 3, 4, 5, 6, 7].map(n => {
              const max = modelo === 'VCD80S2' ? 1 : modelo === 'VCD80S3' ? 6 : 7;
              if (n > max) return null;
              return (
                <button
                  key={n}
                  onClick={() => { setCantSecciones(n); setPaso(3); }}
                  className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold"
                >
                  {n} Secc.
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PASO 3: Configuración de Secciones */}
      {paso === 3 && (
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">3. Configurando Sección {seccionActual + 1} de {cantSecciones}</h2>
          </div>

          {subPaso === 'control' && (
            <>
              <h3 className="text-sm font-medium text-slate-500 mb-3">Seleccioná el Control</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {getControles().map(c => (
                  <OpcionBoton
                    key={c.id}
                    op={c}
                    isSelected={secciones[seccionActual]?.control === c.id}
                    onClick={() => {
                      const nuevas = [...secciones];
                      nuevas[seccionActual].control = c.id;
                      setSecciones(nuevas);
                      setSubPaso('vastago');
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {subPaso === 'vastago' && (
            <>
              <h3 className="text-sm font-medium text-slate-500 mb-3">Seleccioná el Vástago</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {getVastagos().map(v => (
                  <OpcionBoton
                    key={v.id}
                    op={v}
                    isSelected={secciones[seccionActual]?.vastago === v.id}
                    onClick={() => {
                      const nuevas = [...secciones];
                      nuevas[seccionActual].vastago = v.id;
                      setSecciones(nuevas);
                      setSubPaso('centrado');
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {subPaso === 'centrado' && (
            <>
              <h3 className="text-sm font-medium text-slate-500 mb-3">Seleccioná el Centrado</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {getCentrados().map(c => (
                  <OpcionBoton
                    key={c.id}
                    op={c}
                    isSelected={secciones[seccionActual]?.centrado === c.id}
                    onClick={() => {
                      const nuevas = [...secciones];
                      nuevas[seccionActual].centrado = c.id;
                      setSecciones(nuevas);
                      
                      if (seccionActual < cantSecciones - 1) {
                        setSeccionActual(seccionActual + 1);
                        setSubPaso('control');
                      } else {
                        setPaso(4);
                      }
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* PASO 4: Salida */}
      {paso === 4 && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">4. Tipo de Salida</h2>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => { setSalida('STD'); setPaso(5); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">Salida Estándar</button>
            <button onClick={() => { setSalida('SER'); setPaso(5); }} className="p-4 rounded-lg border-2 border-slate-200 hover:border-brand text-center font-semibold">Salida en Serie</button>
          </div>
        </div>
      )}

      {/* PASO 5: Resultado */}
      {paso === 5 && (
        <div className="card text-center space-y-4 bg-slate-50">
          <h2 className="text-lg font-semibold">Código Armado:</h2>
          <div className="text-xl font-mono bg-white p-3 rounded border text-brand font-bold break-all">{armarCodigo()}</div>
          <button onClick={buscarProducto} disabled={buscando} className="btn-primary w-full py-3">
            {buscando ? 'Buscando...' : 'Buscar Precio y Disponibilidad'}
          </button>
          {error && <div className="text-red-600 bg-red-50 p-3 rounded text-sm">{error}</div>}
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