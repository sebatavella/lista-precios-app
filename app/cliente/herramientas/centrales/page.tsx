'use client';
import { useState } from 'react';
import BotonVolver from '../../components/BotonVolver';
import BotonImprimir from '../../components/BotonImprimir';

export default function CentralesPage() {
  // Inputs
  const [presion, setPresion] = useState(150);
  const [unidadPresion, setUnidadPresion] = useState('bar');
  const [caudal, setCaudal] = useState(16);
  const [unidadCaudal, setUnidadCaudal] = useState('L/min');
  const [rpm, setRpm] = useState(1500);
  const [rendimiento, setRendimiento] = useState(93);
  const [unidadPotencia, setUnidadPotencia] = useState('kW');

  const [resultado, setResultado] = useState<any>(null);

  // Factores de conversión
  const factorPresion: Record<string, number> = {
    'bar': 1,
    'MPa': 10,
    'PSI': 0.0689476,
    'kg/cm²': 0.980665,
  };

  const factorCaudal: Record<string, number> = {
    'L/min': 1,
    'cm³/min': 1 / 1000,
    'm³/h': 1000 / 60,
    'Gal/min': 3.78541,
    'm³/s': 60000,
  };

  const factorPotenciaSalida: Record<string, number> = {
    'kW': 1,
    'W': 1000,
    'HP': 1.34102,
    'CV': 1.35962,
  };

  const calcular = () => {
    const presionBar = presion * factorPresion[unidadPresion];
    const caudalLmin = caudal * factorCaudal[unidadCaudal];
    const rendDecimal = rendimiento / 100;

    const potenciaKW = (presionBar * caudalLmin) / 600 / rendDecimal;
    const potenciaSalida = potenciaKW * factorPotenciaSalida[unidadPotencia];

    const volumenTanque = 2.5 * caudalLmin;

    setResultado({
      potencia: potenciaSalida.toFixed(2),
      unidadPotencia,
      volumenTanque: volumenTanque.toFixed(1),
      rpm,
    });
  };

  const reset = () => {
    setPresion(150);
    setUnidadPresion('bar');
    setCaudal(16);
    setUnidadCaudal('L/min');
    setRpm(1500);
    setRendimiento(93);
    setUnidadPotencia('kW');
    setResultado(null);
  };

  const cotizar = () => {
    if (!resultado) return;
    const telefono = '5491100000000'; // Tu número
    const msg = encodeURIComponent(
      `Hola, necesito cotizar una central hidráulica:\n\n` +
      `- Presión: ${presion} ${unidadPresion}\n` +
      `- Caudal: ${caudal} ${unidadCaudal}\n` +
      `- RPM Motor: ${rpm}\n` +
      `- Rendimiento: ${rendimiento}%\n\n` +
      `Resultados:\n` +
      `- Potencia motor: ${resultado.potencia} ${resultado.unidadPotencia}\n` +
      `- Volumen tanque sugerido: ${resultado.volumenTanque} L`
    );
    window.open(`https://wa.me/${telefono}?text=${msg}`, '_blank');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex gap-4 mb-4">
        <BotonVolver href="/cliente/herramientas" />
        <BotonImprimir />
      </div>
   
      <h1 className="text-2xl font-bold text-brand mb-1">🏭 Centrales Hidráulicas</h1>
      <p className="text-sm text-slate-500 mb-6">Calculá la potencia del motor y el volumen del tanque.</p>

      {/* Esquema */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-3">📐 Esquema</h2>
        <div className="flex justify-center"><EsquemaCentral /></div>
      </div>

      {/* Inputs */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-4">Datos de entrada</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Presión de trabajo</label>
            <div className="flex gap-2">
              <input type="number" value={presion} onChange={(e) => setPresion(Number(e.target.value))} className="input" />
              <select value={unidadPresion} onChange={(e) => setUnidadPresion(e.target.value)} className="input w-28">
                {Object.keys(factorPresion).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Caudal teórico</label>
            <div className="flex gap-2">
              <input type="number" value={caudal} onChange={(e) => setCaudal(Number(e.target.value))} className="input" />
              <select value={unidadCaudal} onChange={(e) => setUnidadCaudal(e.target.value)} className="input w-28">
                {Object.keys(factorCaudal).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">RPM del motor</label>
            <select value={rpm} onChange={(e) => setRpm(Number(e.target.value))} className="input">
              <option value={900}>900 RPM</option>
              <option value={1500}>1500 RPM</option>
              <option value={3000}>3000 RPM</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium">Rendimiento (%)</label>
            <input type="number" value={rendimiento} onChange={(e) => setRendimiento(Number(e.target.value))} className="input" min="1" max="100" />
          </div>

          <div>
            <label className="text-sm font-medium">Unidad de potencia</label>
            <select value={unidadPotencia} onChange={(e) => setUnidadPotencia(e.target.value)} className="input">
              {Object.keys(factorPotenciaSalida).map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={calcular} className="btn-primary flex-1">Calcular</button>
          <button onClick={reset} className="btn-ghost">Reiniciar</button>
        </div>
      </div>

      {/* Resultados */}
      {resultado && (
        <>
          <div className="card">
            <h2 className="font-semibold text-brand mb-4">Resultados</h2>
            <div className="space-y-3">
              <ResultadoFila label={`⚡ Potencia del motor`} valor={`${resultado.potencia} ${resultado.unidadPotencia}`} detalle={`A ${resultado.rpm} RPM`} />
              <ResultadoFila label={`🛢️ Volumen de tanque`} valor={`${resultado.volumenTanque} L`} detalle="Factor 2.5 x Caudal" />
            </div>
          </div>

          <button onClick={cotizar} className="btn-primary w-full py-3 text-base bg-green-600 hover:bg-green-700 flex items-center justify-center gap-2">
            💬 Cotizar esta central por WhatsApp
          </button>
        </>
      )}
    </div>
  );
}

function ResultadoFila({ label, valor, detalle }: { label: string; valor: string; detalle?: string }) {
  return (
    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
      <span className="font-medium text-slate-700">{label}</span>
      <div className="text-right">
        <div className="font-bold text-brand text-lg">{valor}</div>
        {detalle && <div className="text-xs text-slate-500">{detalle}</div>}
      </div>
    </div>
  );
}

function EsquemaCentral() {
  return (
    <svg viewBox="0 0 500 200" className="w-full max-w-xl h-auto">
      <rect x="40" y="60" width="80" height="80" rx="8" fill="#1E3A6E" stroke="#152A50" strokeWidth="2" />
      <text x="80" y="95" textAnchor="middle" fontSize="24" fill="white" fontWeight="bold">⚡</text>
      <text x="80" y="125" textAnchor="middle" fontSize="10" fill="white">Motor</text>

      <line x1="120" y1="100" x2="170" y2="100" stroke="#374151" strokeWidth="3" />

      <circle cx="200" cy="100" r="30" fill="#E63329" stroke="#B8241C" strokeWidth="2" />
      <text x="200" y="100" textAnchor="middle" fontSize="20" fill="white" fontWeight="bold">⚙️</text>
      <text x="200" y="145" textAnchor="middle" fontSize="10" fill="#374151">Bomba</text>

      <line x1="230" y1="100" x2="330" y2="100" stroke="#E63329" strokeWidth="3" />
      <polygon points="330,100 322,96 322,104" fill="#E63329" />
      <text x="280" y="90" textAnchor="middle" fontSize="10" fill="#E63329" fontWeight="bold">Presión</text>

      <rect x="340" y="70" width="120" height="80" rx="4" fill="#16A34A" stroke="#15803D" strokeWidth="2" />
      <rect x="340" y="70" width="120" height="15" fill="#15803D" />
      <text x="400" y="115" textAnchor="middle" fontSize="20" fill="white" fontWeight="bold">🛢️</text>
      <text x="400" y="140" textAnchor="middle" fontSize="10" fill="white">Tanque</text>

      <line x1="340" y1="130" x2="200" y2="140" stroke="#16A34A" strokeWidth="2" strokeDasharray="5,3" />
      <line x1="200" y1="140" x2="80" y2="160" stroke="#16A34A" strokeWidth="2" strokeDasharray="5,3" />
      <text x="280" y="175" textAnchor="middle" fontSize="10" fill="#16A34A">Retorno</text>

      <text x="250" y="25" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#1E3A6E">Central Hidráulica</text>
    </svg>
  );
}