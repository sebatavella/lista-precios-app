'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useCarrito } from '@/lib/carrito';
import { formatMoney } from '@/lib/utils';
import BotonVolver from '../components/BotonVolver';
import SolicitarCodigo from '../components/SolicitarCodigo';
import { COMBINACIONES_G1, CAUDALES_G1A, CAUDALES_G1B, TAPAS_VARIANTE } from '@/lib/bombas-g1';

// Definimos las opciones basadas en el PDF
const series = ['G1A', 'G1B', 'G1AE', 'BG1G1', 'BG2G1'];
const giros = [{ id: 'D', label: 'Derecha' }, { id: 'I', label: 'Izquierda' }];
const ejes = ['D', 'D1', 'E', 'E3', 'E10', 'E11', 'E14', 'F', 'F1', 'F3', 'F5', 'F7', 'F8', 'F18', 'J', 'J3'];
const tomas = ['D1', 'F', 'F1', 'F4', 'F8', 'F10', 'F12', 'F19'];
const cuerpos = ['F', 'J', 'L'];
const tapas = ['H9', 'L', 'L1', 'LM', 'V', 'V3', 'V6', 'W', 'W4', 'W7', 'W8', 'W13', 'W15', 'W16', 'W17'];

// Para la serie G1A solo se ofrecen combinaciones que existen en la tabla oficial de Ingeniería
const unicos = (xs: string[]) => Array.from(new Set(xs)).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

export default function ConfiguradorBombasPage() {
  const supabase = createClient();
  const router = useRouter();
  const { agregar } = useCarrito();

  const [paso, setPaso] = useState(1);
  const [seleccion, setSeleccion] = useState({
    serie: '', giro: '', caudal: '', eje: '', toma: '', cuerpo: '', tapa: ''
  });
  const [producto, setProducto] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);

  // G1A y G1B usan la tabla oficial de combinaciones de Ingeniería
  const esG1A = seleccion.serie === 'G1A' || seleccion.serie === 'G1B';
  const caudales = seleccion.serie === 'G1B' ? CAUDALES_G1B : CAUDALES_G1A;
  // En G1B el engranaje "E" de la tabla es el E100.
  const ejeSerie = (e: string) => (seleccion.serie === 'G1B' && e === 'E' ? 'E100' : e);
  const opcEje = esG1A ? unicos(COMBINACIONES_G1.map(c => ejeSerie(c[1]))) : ejes;
  const opcToma = esG1A ? unicos(COMBINACIONES_G1.filter(c => ejeSerie(c[1]) === seleccion.eje).map(c => c[2])) : tomas;
  const opcCuerpo = esG1A ? unicos(COMBINACIONES_G1.filter(c => ejeSerie(c[1]) === seleccion.eje && c[2] === seleccion.toma).map(c => c[3])) : cuerpos;
  const tapasTabla = unicos(COMBINACIONES_G1.filter(c => ejeSerie(c[1]) === seleccion.eje && c[2] === seleccion.toma && c[3] === seleccion.cuerpo).map(c => c[4]));
  const opcTapa: any[] = esG1A
    ? tapasTabla.flatMap(t => [t, ...(TAPAS_VARIANTE[[seleccion.eje, seleccion.toma, seleccion.cuerpo, t].join('|')] ?? [])])
    : tapas;

  const armarCodigo = () => {
    return `${seleccion.serie}-${seleccion.giro}-${seleccion.caudal}-${seleccion.eje}-${seleccion.toma}-${seleccion.cuerpo}-${seleccion.tapa}`.toUpperCase();
  };

  const buscarProducto = async () => {
    setBuscando(true);
    setError(null);
    const codigo = armarCodigo();

    const { data } = await supabase
      .from('productos')
      .select('*')
      .eq('codigo_configurador', codigo)
      .eq('activo', true)
      .single();

    if (data) {
      setProducto(data);
    } else {
      setError(codigo);
    }
    setBuscando(false);
  };

  const handleAgregar = () => {
    if (!producto) return;
    agregar({
      producto_id: producto.id,
      sku: producto.sku,
      nombre: producto.nombre,
      moneda: producto.moneda,
      cantidad: 1,
      precio_neto: producto.precio_neto,
      iva_pct: producto.iva_pct,
      imagen_url: producto.imagen_url,
    });
    router.push('/cliente/carrito');
  };

  const reiniciar = () => {
    setPaso(1);
    setSeleccion({ serie: '', giro: '', caudal: '', eje: '', toma: '', cuerpo: '', tapa: '' });
    setProducto(null);
    setError(null);
  };

  // Imagen de cada opción: /configurador/<carpeta>/<valor>.png (si no existe, se muestra solo el texto)
  const Imagen = ({ src }: { src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="mx-auto mb-2 h-20 w-full object-contain"
      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
  );

  const GiroEsquema = ({ horario }: { horario: boolean }) => (
    <svg viewBox="0 0 80 80" className="mx-auto mb-2 h-20 w-20" aria-hidden="true">
      <circle cx="40" cy="40" r="6" fill="#334155" />
      <path d={horario ? 'M40 12 A28 28 0 1 1 12 40' : 'M40 12 A28 28 0 1 0 68 40'}
        fill="none" stroke="#1d4ed8" strokeWidth="4" strokeLinecap="round" />
      <path d={horario ? 'M4 44 L20 44 L12 30 Z' : 'M60 44 L76 44 L68 30 Z'} fill="#1d4ed8" />
    </svg>
  );

  const Selector = ({ opciones, campo, titulo, carpeta, nota }: { opciones: any[], campo: keyof typeof seleccion, titulo: string, carpeta?: string, nota?: string }) => (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-brand">{titulo}</h2>
      {nota && <p className="text-sm text-slate-500">{nota}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {opciones.map((op) => {
          const valor = typeof op === 'string' ? op : op.id;
          const label = typeof op === 'string' ? op : op.label;
          return (
            <button
              key={valor}
              onClick={() => {
                setSeleccion({ ...seleccion, [campo]: valor });
                setPaso(paso + 1);
              }}
              className={`p-4 rounded-lg border-2 text-center transition-all ${
                seleccion[campo] === valor ? 'border-brand bg-blue-50' : 'border-slate-200 hover:border-blue-300'
              }`}
            >
              {campo === 'giro' && <GiroEsquema horario={valor === 'D'} />}
              {campo === 'serie' && (valor === 'G1A' || valor === 'G1B') && <Imagen src={`/configurador/${valor.toLowerCase()}.jpg`} />}
              {carpeta && <Imagen src={`/configurador/${carpeta}/${valor}.png`} />}
              <div className="font-semibold text-lg">{valor}</div>
              {typeof op !== 'string' && <div className="text-xs text-slate-500">{label}</div>}
              {campo === 'caudal' && <div className="text-xs text-slate-500">L/min @ 2000 rpm</div>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <BotonVolver href="/cliente/configuradores" />

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-brand">Configurador de Bombas</h1>
          <p className="text-sm text-slate-500">Armá el código exacto de tu bomba paso a paso.</p>
        </div>
        <button onClick={reiniciar} className="text-sm text-slate-500 hover:text-red-500 underline">Reiniciar</button>
      </div>

      {/* Barra de progreso */}
      <div className="flex gap-1 h-2 bg-slate-200 rounded-full overflow-hidden">
        {[1, 2, 3, 4, 5, 6, 7].map(p => (
          <div key={p} className={`flex-1 ${paso >= p ? 'bg-brand' : 'bg-transparent'}`} />
        ))}
      </div>

      <div className="card min-h-[300px] flex flex-col justify-center">
        {paso === 1 && <Selector opciones={series} campo="serie" titulo="1. Elegí la Serie" />}
        {paso === 2 && <Selector opciones={giros} campo="giro" titulo="2. Elegí el Giro" nota="Visto desde el extremo del eje: derecha = sentido horario, izquierda = antihorario." />}
        {paso === 3 && <Selector opciones={caudales.map(c => (c === '3' && seleccion.serie === 'G1A' ? { id: c, label: '(4 nominal)' } : c))} campo="caudal" titulo="3. Elegí el Caudal (L/min @ 2000 rpm)" />}
        {paso === 4 && <Selector opciones={opcEje} campo="eje" titulo="4. Elegí el Tipo de Eje" carpeta="eje" />}
        {paso === 5 && <Selector opciones={opcToma} campo="toma" titulo="5. Elegí la Toma" carpeta="toma" />}
        {paso === 6 && <Selector opciones={opcCuerpo} campo="cuerpo" titulo="6. Elegí el Tipo de Cuerpo" carpeta="cuerpo" />}
        {paso === 7 && <Selector opciones={opcTapa} campo="tapa" titulo="7. Elegí la Tapa Trasera" carpeta="tapa" />}

        {paso > 1 && !producto && (
          <div className="mt-6 flex justify-start">
            <button onClick={() => setPaso(paso - 1)} className="text-sm text-slate-500 hover:text-brand">
              ← Volver al paso anterior
            </button>
          </div>
        )}
      </div>

      {paso > 7 && !producto && (
        <div className="card text-center space-y-4">
          <h2 className="text-xl font-semibold">Código Armado:</h2>
          <div className="text-2xl font-mono bg-slate-100 p-3 rounded text-brand font-bold">
            {armarCodigo()}
          </div>
          <button onClick={buscarProducto} disabled={buscando} className="btn-primary w-full py-3">
            {buscando ? 'Buscando...' : 'Buscar Precio y Disponibilidad'}
          </button>
          {error && <SolicitarCodigo configurador="bombas" codigo={error} />}
        </div>
      )}

      {producto && (
        <div className="card border-green-200 bg-green-50">
          <h2 className="text-xl font-semibold text-green-800 mb-2">¡Producto Encontrado!</h2>
          <div className="flex justify-between items-start bg-white p-4 rounded border border-green-100">
            <div>
              <div className="text-xs font-mono text-slate-500">{producto.sku}</div>
              <div className="font-semibold text-lg">{producto.nombre}</div>
              <div className="text-sm text-slate-500 mt-1">Código: {producto.codigo_configurador}</div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-brand">{formatMoney(producto.precio_neto, producto.moneda)}</div>
              <div className="text-xs text-slate-400 uppercase">Precio de lista unitario</div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={handleAgregar} className="btn-primary flex-1 py-3">Agregar al Carrito</button>
            <button onClick={reiniciar} className="btn-ghost">Configurar otra</button>
          </div>
        </div>
      )}
    </div>
  );
}