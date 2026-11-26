'use client';
import { useState } from 'react';
import BotonVolver from '../../components/BotonVolver';
import BotonImprimir from '../../components/BotonImprimir';

export default function CaneriasPage() {
  const [caudal, setCaudal] = useState(25);
  const [unidad, setUnidad] = useState('L/min');
  const [resultado, setResultado] = useState<any>(null);

  // Factores de conversión a L/min
  const factores: Record<string, number> = {
    'L/min': 1,
    'cm3/min': 1 / 1000,
    'm3/h': 1000 / 60,
    'Gal/min': 3.78541,
    'm3/s': 60000,
  };

  const calcular = () => {
    const caudalLmin = caudal * factores[unidad];
    const aspiracion_mm = Math.sqrt(caudalLmin * 20);
    const presion_mm = Math.sqrt(caudalLmin * 5);
    const retorno_mm = Math.sqrt(caudalLmin * 10);

    setResultado({
      aspiracion: { mm: aspiracion_mm.toFixed(2), pulg: (aspiracion_mm / 25.4).toFixed(3) },
      presion: { mm: presion_mm.toFixed(2), pulg: (presion_mm / 25.4).toFixed(3) },
      retorno: { mm: retorno_mm.toFixed(2), pulg: (retorno_mm / 25.4).toFixed(3) },
    });
  };

  const reset = () => {
    setCaudal(25);
    setUnidad('L/min');
    setResultado(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex gap-4 mb-4">
        <BotonVolver href="/cliente/herramientas" />
        <BotonImprimir />
      </div>
      
      <h1 className="text-2xl font-bold text-brand mb-1">📏 Cañerías</h1>
      <p className="text-sm text-slate-500 mb-6">Calculá el diámetro interno necesario según el caudal.</p>

      {/* Esquema de la cañería */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-3">📐 Medidas</h2>
        <div className="flex justify-center">
          <EsquemaCaneria />
        </div>
        <p className="text-xs text-slate-500 text-center mt-2">El diámetro a medir es el interno (luz del caño).</p>
      </div>

      {/* Inputs */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-4">Datos de entrada</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Caudal de trabajo</label>
            <input type="number" value={caudal} onChange={(e) => setCaudal(Number(e.target.value))} className="input" min="0" step="0.1" />
          </div>
          <div>
            <label className="text-sm font-medium">Unidad de caudal</label>
            <select value={unidad} onChange={(e) => setUnidad(e.target.value)} className="input">
              {Object.keys(factores).map((u) => <option key={u} value={u}>{u}</option>)}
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
        <div className="card">
          <h2 className="font-semibold text-brand mb-4">Resultados</h2>
          <div className="space-y-3">
            <ResultadoFila label="🟦 Aspiración" mm={resultado.aspiracion.mm} pulg={resultado.aspiracion.pulg} />
            <ResultadoFila label="🟥 Presión" mm={resultado.presion.mm} pulg={resultado.presion.pulg} />
            <ResultadoFila label="🟨 Retorno" mm={resultado.retorno.mm} pulg={resultado.retorno.pulg} />
          </div>
          <div className="mt-4 p-3 bg-yellow-50 border-l-4 border-yellow-400 text-xs text-gray-700">
            ⚠️ Los valores son orientativos. Consultá con el departamento técnico para aplicaciones críticas.
          </div>
        </div>
      )}
    </div>
  );
}

function ResultadoFila({ label, mm, pulg }: { label: string; mm: string; pulg: string }) {
  return (
    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
      <span className="font-medium text-slate-700">{label}</span>
      <div className="text-right">
        <div className="font-bold text-brand text-lg">{mm} mm</div>
        <div className="text-xs text-slate-500">{pulg}"</div>
      </div>
    </div>
  );
}

function EsquemaCaneria() {
  return (
    <svg viewBox="0 0 500 180" className="w-full max-w-xl h-auto">
      <rect x="60" y="50" width="380" height="15" fill="#1E3A6E" opacity="0.4" />
      <rect x="60" y="115" width="380" height="15" fill="#1E3A6E" opacity="0.4" />
      <line x1="60" y1="50" x2="440" y2="50" stroke="#1E3A6E" strokeWidth="2" />
      <line x1="60" y1="130" x2="440" y2="130" stroke="#1E3A6E" strokeWidth="2" />
      <rect x="60" y="65" width="380" height="50" fill="#DBEAFE" />
      <line x1="40" y1="65" x2="40" y2="115" stroke="#E63329" strokeWidth="2" />
      <line x1="35" y1="65" x2="45" y2="65" stroke="#E63329" strokeWidth="2" />
      <line x1="35" y1="115" x2="45" y2="115" stroke="#E63329" strokeWidth="2" />
      <polygon points="40,65 37,73 43,73" fill="#E63329" />
      <polygon points="40,115 37,107 43,107" fill="#E63329" />
      <text x="20" y="95" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#E63329" transform="rotate(-90 20 95)">Ø int</text>
      <text x="250" y="160" textAnchor="middle" fontSize="12" fontStyle="italic" fill="#6B7280">Corte transversal</text>
    </svg>
  );
}