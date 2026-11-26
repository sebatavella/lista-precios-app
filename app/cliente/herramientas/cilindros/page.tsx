'use client';
import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import BotonVolver from '../../components/BotonVolver';
import BotonImprimir from '../../components/BotonImprimir';

export default function CilindrosPage() {
  const supabase = createClient();

  // Catálogos desde Supabase
  const [camisas, setCamisas] = useState<any[]>([]);
  const [vastagos, setVastagos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Inputs
  const [camisaId, setCamisaId] = useState<number | null>(null);
  const [vastagoId, setVastagoId] = useState<number | null>(null);
  const [caudal, setCaudal] = useState(45);
  const [unidadCaudal, setUnidadCaudal] = useState('L/min');
  const [presion, setPresion] = useState(150);
  const [unidadPresion, setUnidadPresion] = useState('bar');
  const [carrera, setCarrera] = useState(130);
  const [unidadCarrera, setUnidadCarrera] = useState('mm');
  const [lp, setLp] = useState(0.5);

  // Unidades de salida
  const [unidadFuerza, setUnidadFuerza] = useState('Kgf');
  const [unidadVelocidad, setUnidadVelocidad] = useState('m/s');

  // Resultados
  const [resultado, setResultado] = useState<any>(null);

  // Factores de conversión
  const factorCaudal: Record<string, number> = { 'L/min': 1, 'cm³/min': 0.001, 'm³/h': 1000 / 60, 'Gal/min': 3.78541 };
  const factorPresion: Record<string, number> = { 'bar': 1, 'MPa': 10, 'PSI': 0.0689476 };
  const factorCarrera: Record<string, number> = { 'mm': 1, 'cm': 10, 'm': 1000 };
  const factorFuerzaSalida: Record<string, number> = { 'Kgf': 1, 'N': 9.80665, 'kN': 0.00980665, 'Lbf': 2.20462 };
  const factorVelocidadSalida: Record<string, number> = { 'm/s': 1, 'mm/s': 1000, 'cm/s': 100 };

  // Cargar catálogos
  useEffect(() => {
    Promise.all([
      supabase.from('camisas').select('*').eq('activo', true).order('diametro_pulgadas'),
      supabase.from('vastagos').select('*').eq('activo', true).order('diametro_mm'),
    ]).then(([camisasRes, vastagosRes]) => {
      if (camisasRes.data && camisasRes.data.length > 0) {
        setCamisas(camisasRes.data);
        setCamisaId(camisasRes.data[0].id);
      }
      if (vastagosRes.data && vastagosRes.data.length > 0) {
        setVastagos(vastagosRes.data);
        const vd = vastagosRes.data.find((v: any) => v.diametro_mm === 38.1);
        setVastagoId(vd ? vd.id : vastagosRes.data[0].id);
      }
      setLoading(false);
    });
  }, []);

  const calcular = () => {
    const camisa = camisas.find((c) => c.id === camisaId);
    const vastago = vastagos.find((v) => v.id === vastagoId);
    if (!camisa || !vastago) return;

    const caudLmin = caudal * factorCaudal[unidadCaudal];
    const caudM3s = caudLmin / 1000 / 60;
    const presBar = presion * factorPresion[unidadPresion];
    const presKgcm2 = presBar * 1.01972;
    const carrMm = carrera * factorCarrera[unidadCarrera];

    const D_camisa_mm = camisa.diametro_pulgadas * 25.4;
    const D_camisa_cm = D_camisa_mm / 10;
    const D_camisa_m = D_camisa_mm / 1000;
    const d_vastago_mm = vastago.diametro_mm;
    const d_vastago_cm = d_vastago_mm / 10;
    const d_vastago_m = d_vastago_mm / 1000;

    const A_camisa_m2 = Math.PI * Math.pow(D_camisa_m / 2, 2);
    const A_anular_m2 = Math.PI * (Math.pow(D_camisa_m / 2, 2) - Math.pow(d_vastago_m / 2, 2));
    const A_camisa_cm2 = Math.PI * Math.pow(D_camisa_cm / 2, 2);
    const A_anular_cm2 = Math.PI * (Math.pow(D_camisa_cm / 2, 2) - Math.pow(d_vastago_cm / 2, 2));

    const v_apertura_ms = caudM3s / A_camisa_m2;
    const v_cierre_ms = caudM3s / A_anular_m2;

    const E = 2100000;
    const I = (Math.PI * Math.pow(d_vastago_cm, 4)) / 64;
    const numerador = Math.pow(Math.PI, 2) * E * I;
    const denominador = presKgcm2 * A_camisa_cm2;
    const L_max_cm = Math.sqrt(numerador / denominador) / lp;
    const L_max_mm = L_max_cm * 10;

    const F_piston_Kgf = presKgcm2 * A_camisa_cm2;
    const F_vastago_Kgf = presKgcm2 * A_anular_cm2;

    const carrM = carrMm / 1000;
    const t_apertura = carrM / v_apertura_ms;
    const t_cierre = carrM / v_cierre_ms;

    setResultado({
      velocidadApertura: v_apertura_ms * factorVelocidadSalida[unidadVelocidad],
      velocidadCierre: v_cierre_ms * factorVelocidadSalida[unidadVelocidad],
      carreraMax: L_max_mm,
      carreraSolicitada: carrMm,
      cumplePandeo: carrMm <= L_max_mm,
      fuerzaPiston: F_piston_Kgf * factorFuerzaSalida[unidadFuerza],
      fuerzaVastago: F_vastago_Kgf * factorFuerzaSalida[unidadFuerza],
      tiempoApertura: t_apertura,
      tiempoCierre: t_cierre,
      areas: { camisa_cm2: A_camisa_cm2, anular_cm2: A_anular_cm2 },
      dimensiones: { D_camisa_mm, d_vastago_mm, D_camisa_pulg: camisa.diametro_pulgadas },
    });
  };

  const reset = () => {
    if (camisas.length > 0) setCamisaId(camisas[0].id);
    if (vastagos.length > 0) {
      const vd = vastagos.find((v) => v.diametro_mm === 38.1);
      setVastagoId(vd ? vd.id : vastagos[0].id);
    }
    setCaudal(45);
    setUnidadCaudal('L/min');
    setPresion(150);
    setUnidadPresion('bar');
    setCarrera(130);
    setUnidadCarrera('mm');
    setLp(0.5);
    setResultado(null);
  };

  // Función para armar el mensaje de WhatsApp
  const cotizar = () => {
    if (!resultado) return;
    const telefono = '5491100000000'; // Número de Hydrom
    const msg = encodeURIComponent(
      `Hola, necesito cotizar un cilindro con estas especificaciones:\n\n` +
      `- Camisa: ${resultado.dimensiones.D_camisa_pulg}" (${resultado.dimensiones.D_camisa_mm.toFixed(1)} mm)\n` +
      `- Vástago: ${resultado.dimensiones.d_vastago_mm} mm\n` +
      `- Presión: ${presion} ${unidadPresion}\n` +
      `- Caudal: ${caudal} ${unidadCaudal}\n` +
      `- Carrera: ${carrera} ${unidadCarrera}\n\n` +
      `Resultados calculados:\n` +
      `- Fuerza pistón: ${resultado.fuerzaPiston.toFixed(1)} ${unidadFuerza}\n` +
      `- Velocidad apertura: ${resultado.velocidadApertura.toFixed(3)} ${unidadVelocidad}`
    );
    window.open(`https://wa.me/${telefono}?text=${msg}`, '_blank');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex gap-4 mb-4">
        <BotonVolver href="/cliente/herramientas" />
        <BotonImprimir />
      </div>
    
      <h1 className="text-2xl font-bold text-brand mb-1">🔧 Cilindros Hidráulicos</h1>
      <p className="text-sm text-slate-500 mb-6">Calculá velocidad, fuerza, tiempos y validá el pandeo del vástago.</p>

      {/* Esquema del cilindro */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-3">📐 Medidas</h2>
        <div className="flex justify-center"><EsquemaCilindro /></div>
      </div>

      {/* Inputs */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-4">Datos de entrada</h2>
        {loading ? <p className="text-slate-500">Cargando catálogos...</p> : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium">Diámetro de camisa</label>
                <select value={camisaId || ''} onChange={(e) => setCamisaId(Number(e.target.value))} className="input">
                  {camisas.map((c) => <option key={c.id} value={c.id}>{c.diametro_pulgadas}" ({(c.diametro_pulgadas * 25.4).toFixed(1)} mm)</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Diámetro de vástago</label>
                <select value={vastagoId || ''} onChange={(e) => setVastagoId(Number(e.target.value))} className="input">
                  {vastagos.map((v) => <option key={v.id} value={v.id}>{v.diametro_mm} mm</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Caudal</label>
                <div className="flex gap-2">
                  <input type="number" value={caudal} onChange={(e) => setCaudal(Number(e.target.value))} className="input" />
                  <select value={unidadCaudal} onChange={(e) => setUnidadCaudal(e.target.value)} className="input w-24">
                    {Object.keys(factorCaudal).map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Presión</label>
                <div className="flex gap-2">
                  <input type="number" value={presion} onChange={(e) => setPresion(Number(e.target.value))} className="input" />
                  <select value={unidadPresion} onChange={(e) => setUnidadPresion(e.target.value)} className="input w-24">
                    {Object.keys(factorPresion).map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Carrera</label>
                <div className="flex gap-2">
                  <input type="number" value={carrera} onChange={(e) => setCarrera(Number(e.target.value))} className="input" />
                  <select value={unidadCarrera} onChange={(e) => setUnidadCarrera(e.target.value)} className="input w-24">
                    {Object.keys(factorCarrera).map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Selector LP */}
            <div className="mt-6">
              <label className="text-sm font-medium mb-3 block">Tipo de sujeción</label>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <LpCard valor={2} lp={lp} setLp={setLp} titulo="Empotrado / Libre" />
                <LpCard valor={1} lp={lp} setLp={setLp} titulo="Articulado / Articulado" />
                <LpCard valor={0.7071} lp={lp} setLp={setLp} titulo="Empotrado / Articulado" />
                <LpCard valor={0.5} lp={lp} setLp={setLp} titulo="Empotrado / Empotrado" />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button onClick={calcular} className="btn-primary flex-1">Calcular</button>
              <button onClick={reset} className="btn-ghost">Reiniciar</button>
            </div>
          </>
        )}
      </div>

      {/* Resultados */}
      {resultado && (
        <>
          <div className={`card border-l-4 ${resultado.cumplePandeo ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
            <div className="flex items-center gap-3">
              <span className="text-3xl">{resultado.cumplePandeo ? '✅' : '⚠️'}</span>
              <div>
                <div className="font-bold text-lg">{resultado.cumplePandeo ? 'Carrera Admisible' : 'Carrera Excede el Límite'}</div>
                <div className="text-sm text-gray-600">Solicitada: {resultado.carreraSolicitada.toFixed(0)} mm | Máx: {resultado.carreraMax.toFixed(0)} mm</div>
              </div>
            </div>
          </div>

          <div className="card mb-4">
            <h2 className="font-semibold text-brand mb-4">🏃 Velocidades y Tiempos</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ResultadoFila label="⬆️ Velocidad Apertura" valor={`${resultado.velocidadApertura.toFixed(3)} ${unidadVelocidad}`} />
              <ResultadoFila label="⬇️ Velocidad Cierre" valor={`${resultado.velocidadCierre.toFixed(3)} ${unidadVelocidad}`} />
              <ResultadoFila label="⏱️ Tiempo Apertura" valor={`${resultado.tiempoApertura.toFixed(2)} s`} />
              <ResultadoFila label="⏱️ Tiempo Cierre" valor={`${resultado.tiempoCierre.toFixed(2)} s`} />
            </div>
          </div>

          <div className="card mb-4">
            <h2 className="font-semibold text-brand mb-4">💪 Fuerzas</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ResultadoFila label="➡️ Fuerza Pistón" valor={`${resultado.fuerzaPiston.toFixed(1)} ${unidadFuerza}`} />
              <ResultadoFila label="⬅️ Fuerza Vástago" valor={`${resultado.fuerzaVastago.toFixed(1)} ${unidadFuerza}`} />
            </div>
          </div>

          {/* Botón de Cotizar */}
          <button onClick={cotizar} className="btn-primary w-full py-3 text-base bg-green-600 hover:bg-green-700 flex items-center justify-center gap-2">
            💬 Cotizar este cilindro por WhatsApp
          </button>
        </>
      )}
    </div>
  );
}

// --- Componentes auxiliares ---

function ResultadoFila({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
      <span className="font-medium text-slate-700">{label}</span>
      <div className="font-bold text-brand text-lg">{valor}</div>
    </div>
  );
}

function LpCard({ valor, lp, setLp, titulo }: { valor: number; lp: number; setLp: (v: number) => void; titulo: string }) {
  const seleccionado = lp === valor;
  return (
    <button type="button" onClick={() => setLp(valor)}
      className={`p-3 rounded-lg border-2 transition text-left ${seleccionado ? 'border-brand bg-blue-50' : 'border-slate-200 hover:border-blue-300'}`}>
      <div className="text-xs font-bold text-brand">LP = {valor}</div>
      <div className="text-xs font-medium text-slate-700">{titulo}</div>
    </button>
  );
}

function EsquemaCilindro() {
  return (
    <svg viewBox="0 0 560 400" className="w-full max-w-2xl h-auto">
      {/* CILINDRO CERRADO */}
      <rect x="60" y="40" width="20" height="90" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <rect x="80" y="40" width="200" height="12" fill="#1E3A6E" opacity="0.3" />
      <rect x="80" y="118" width="200" height="12" fill="#1E3A6E" opacity="0.3" />
      <line x1="80" y1="40" x2="280" y2="40" stroke="#1E3A6E" strokeWidth="2" />
      <line x1="80" y1="130" x2="280" y2="130" stroke="#1E3A6E" strokeWidth="2" />
      <rect x="280" y="40" width="15" height="90" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <rect x="85" y="52" width="25" height="66" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <rect x="110" y="75" width="185" height="20" fill="#E63329" stroke="#B8241C" strokeWidth="2" />

      {/* Cota D */}
      <line x1="40" y1="40" x2="40" y2="130" stroke="#1E3A6E" strokeWidth="2" />
      <line x1="35" y1="40" x2="45" y2="40" stroke="#1E3A6E" strokeWidth="2" />
      <line x1="35" y1="130" x2="45" y2="130" stroke="#1E3A6E" strokeWidth="2" />
      <polygon points="40,40 37,48 43,48" fill="#1E3A6E" />
      <polygon points="40,130 37,122 43,122" fill="#1E3A6E" />
      <text x="20" y="90" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#1E3A6E" transform="rotate(-90 20 90)">D</text>

      {/* Cota d */}
      <line x1="320" y1="75" x2="320" y2="95" stroke="#E63329" strokeWidth="2" />
      <line x1="315" y1="75" x2="325" y2="75" stroke="#E63329" strokeWidth="2" />
      <line x1="315" y1="95" x2="325" y2="95" stroke="#E63329" strokeWidth="2" />
      <polygon points="320,75 317,83 323,83" fill="#E63329" />
      <polygon points="320,95 317,87 323,87" fill="#E63329" />
      <text x="345" y="90" fontSize="14" fontWeight="bold" fill="#E63329">d</text>

      {/* CILINDRO ABIERTO */}
      <rect x="60" y="220" width="20" height="90" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <rect x="80" y="220" width="200" height="12" fill="#1E3A6E" opacity="0.3" />
      <rect x="80" y="298" width="200" height="12" fill="#1E3A6E" opacity="0.3" />
      <line x1="80" y1="220" x2="280" y2="220" stroke="#1E3A6E" strokeWidth="2" />
      <line x1="80" y1="310" x2="280" y2="310" stroke="#1E3A6E" strokeWidth="2" />
      <rect x="280" y="220" width="15" height="90" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <rect x="200" y="232" width="25" height="66" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <rect x="225" y="255" width="130" height="20" fill="#E63329" stroke="#B8241C" strokeWidth="2" />

      {/* Cota Carrera */}
      <line x1="85" y1="130" x2="85" y2="380" stroke="#16A34A" strokeWidth="1" strokeDasharray="4,3" />
      <line x1="200" y1="310" x2="200" y2="380" stroke="#16A34A" strokeWidth="1" strokeDasharray="4,3" />
      <line x1="85" y1="370" x2="200" y2="370" stroke="#16A34A" strokeWidth="2" />
      <line x1="85" y1="365" x2="85" y2="375" stroke="#16A34A" strokeWidth="2" />
      <line x1="200" y1="365" x2="200" y2="375" stroke="#16A34A" strokeWidth="2" />
      <polygon points="85,370 93,367 93,373" fill="#16A34A" />
      <polygon points="200,370 192,367 192,373" fill="#16A34A" />
      <text x="142" y="390" textAnchor="middle" fontSize="15" fontWeight="bold" fill="#16A34A">Carrera</text>
    </svg>
  );
}