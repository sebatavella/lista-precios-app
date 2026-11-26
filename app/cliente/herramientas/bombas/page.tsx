'use client';
import { useState } from 'react';
import BotonVolver from '../../components/BotonVolver';
import BotonImprimir from '../../components/BotonImprimir';

export default function BombasPage() {
  // Inputs
  const [diametroExterior, setDiametroExterior] = useState(48.5);
  const [diametroFondo, setDiametroFondo] = useState(33.5);
  const [largoDentado, setLargoDentado] = useState(40);
  const [unidadLongitud, setUnidadLongitud] = useState('mm');
  const [rpmReferencia, setRpmReferencia] = useState(2000);

  const [resultado, setResultado] = useState<any>(null);

  // Factores de conversión a mm
  const factorLongitud: Record<string, number> = {
    'mm': 1,
    'cm': 10,
    'pulg': 25.4,
  };

  const calcular = () => {
    // Convertir todo a mm
    const D = diametroExterior * factorLongitud[unidadLongitud];
    const d = diametroFondo * factorLongitud[unidadLongitud];
    const L = largoDentado * factorLongitud[unidadLongitud];

    // Fórmulas:
    // Desplazamiento (cm³/rev) = (D² - d²) × (π/4) × L × 0.001
    const desplazamiento = (D * D - d * d) * (Math.PI / 4) * L * 0.001;

    // Caudal (L/min) = (D² - d²) × π × RPM × L × 0.000001 / 4
    const caudalLmin = (D * D - d * d) * Math.PI * rpmReferencia * L * 0.000001 / 4;

    setResultado({
      desplazamiento: desplazamiento.toFixed(2),
      caudal: caudalLmin.toFixed(2),
      rpm: rpmReferencia,
      dimensiones: {
        D: D.toFixed(2),
        d: d.toFixed(2),
        L: L.toFixed(2),
      },
    });
  };

  const reset = () => {
    setDiametroExterior(48.5);
    setDiametroFondo(33.5);
    setLargoDentado(40);
    setUnidadLongitud('mm');
    setRpmReferencia(2000);
    setResultado(null);
  };

  const cotizar = () => {
    if (!resultado) return;
    const telefono = '5491100000000'; // Tu número
    const msg = encodeURIComponent(
      `Hola, necesito cotizar una bomba a engranajes con estas medidas:\n\n` +
      `- Diámetro exterior (D): ${diametroExterior} ${unidadLongitud}\n` +
      `- Diámetro de fondo (d): ${diametroFondo} ${unidadLongitud}\n` +
      `- Largo dentado (L): ${largoDentado} ${unidadLongitud}\n` +
      `- RPM referencia: ${rpmReferencia}\n\n` +
      `Resultados:\n` +
      `- Desplazamiento: ${resultado.desplazamiento} cm³/rev\n` +
      `- Caudal estimado: ${resultado.caudal} L/min`
    );
    window.open(`https://wa.me/${telefono}?text=${msg}`, '_blank');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex gap-4 mb-4">
        <BotonVolver href="/cliente/herramientas" />
        <BotonImprimir />
      </div>
      <h1>...</h1>

      <h1 className="text-2xl font-bold text-brand mb-1">💧 Cubicar Bombas</h1>
      <p className="text-sm text-slate-500 mb-6">Calculá el desplazamiento y el caudal de una bomba de engranajes.</p>

      {/* Esquema */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-3">📐 Medidas</h2>
        <div className="flex justify-center"><EsquemaBomba /></div>
      </div>

      {/* Inputs */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-4">Datos de entrada</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Diámetro exterior (D)</label>
            <input type="number" value={diametroExterior} onChange={(e) => setDiametroExterior(Number(e.target.value))} className="input" step="0.01" />
          </div>
          <div>
            <label className="text-sm font-medium">Diámetro de fondo (d)</label>
            <input type="number" value={diametroFondo} onChange={(e) => setDiametroFondo(Number(e.target.value))} className="input" step="0.01" />
          </div>
          <div>
            <label className="text-sm font-medium">Largo del dentado (L)</label>
            <input type="number" value={largoDentado} onChange={(e) => setLargoDentado(Number(e.target.value))} className="input" step="0.01" />
          </div>
          <div>
            <label className="text-sm font-medium">Unidad de longitud</label>
            <select value={unidadLongitud} onChange={(e) => setUnidadLongitud(e.target.value)} className="input">
              {Object.keys(factorLongitud).map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-medium">RPM de referencia</label>
            <input type="number" value={rpmReferencia} onChange={(e) => setRpmReferencia(Number(e.target.value))} className="input" step="100" />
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
              <ResultadoFila label={`📐 Desplazamiento`} valor={`${resultado.desplazamiento} cm³/rev`} />
              <ResultadoFila label={`🌊 Caudal a ${resultado.rpm} RPM`} valor={`${resultado.caudal} L/min`} />
            </div>
            <div className="mt-4 p-3 bg-slate-50 rounded-lg text-xs text-slate-600">
              <div className="font-semibold text-slate-700 mb-1">Dimensiones normalizadas:</div>
              <div>D = {resultado.dimensiones.D} mm</div>
              <div>d = {resultado.dimensiones.d} mm</div>
              <div>L = {resultado.dimensiones.L} mm</div>
            </div>
          </div>

          <button onClick={cotizar} className="btn-primary w-full py-3 text-base bg-green-600 hover:bg-green-700 flex items-center justify-center gap-2">
            💬 Cotizar esta bomba por WhatsApp
          </button>
        </>
      )}
    </div>
  );
}

function ResultadoFila({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
      <span className="font-medium text-slate-700">{label}</span>
      <div className="font-bold text-brand text-lg">{valor}</div>
    </div>
  );
}

function EsquemaBomba() {
  return (
    <svg viewBox="-30 -30 660 380" className="w-full max-w-2xl h-auto">
      {/* ============ ENGRANAJE VISTO DE FRENTE ============ */}
      <g transform="translate(140, 160)">
        {/* Dientes del engranaje */}
        {Array.from({ length: 12 }).map((_, i) => {
          const angle = (i * 30 * Math.PI) / 180
          const cx = Math.cos(angle) * 80
          const cy = Math.sin(angle) * 80
          return (
            <rect
              key={i}
              x={cx - 8}
              y={cy - 18}
              width="16"
              height="22"
              rx="4"
              fill="#1E3A6E"
              transform={`rotate(${(i * 30) + 90} ${cx} ${cy})`}
            />
          )
        })}
        <circle cx="0" cy="0" r="80" fill="#DBEAFE" stroke="#1E3A6E" strokeWidth="2" />
        <circle cx="0" cy="0" r="62" fill="none" stroke="#E63329" strokeWidth="1.5" strokeDasharray="4,3" />
        <circle cx="0" cy="0" r="20" fill="white" stroke="#1E3A6E" strokeWidth="2" />
        <rect x="-5" y="-15" width="10" height="30" fill="#1E3A6E" />

        {/* Cota D */}
        <line x1="-102" y1="-102" x2="-102" y2="-135" stroke="#1E3A6E" strokeWidth="1" strokeDasharray="3,2" />
        <line x1="102" y1="-102" x2="102" y2="-135" stroke="#1E3A6E" strokeWidth="1" strokeDasharray="3,2" />
        <line x1="-102" y1="-130" x2="102" y2="-130" stroke="#1E3A6E" strokeWidth="1.5" />
        <line x1="-102" y1="-135" x2="-102" y2="-125" stroke="#1E3A6E" strokeWidth="1.5" />
        <line x1="102" y1="-135" x2="102" y2="-125" stroke="#1E3A6E" strokeWidth="1.5" />
        <polygon points="-102,-130 -94,-133 -94,-127" fill="#1E3A6E" />
        <polygon points="102,-130 94,-133 94,-127" fill="#1E3A6E" />
        <text x="0" y="-140" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#1E3A6E">
          D
        </text>

        {/* Cota d */}
        <line x1="-62" y1="62" x2="-62" y2="115" stroke="#E63329" strokeWidth="1" strokeDasharray="3,2" />
        <line x1="62" y1="62" x2="62" y2="115" stroke="#E63329" strokeWidth="1" strokeDasharray="3,2" />
        <line x1="-62" y1="110" x2="62" y2="110" stroke="#E63329" strokeWidth="1.5" />
        <line x1="-62" y1="105" x2="-62" y2="115" stroke="#E63329" strokeWidth="1.5" />
        <line x1="62" y1="105" x2="62" y2="115" stroke="#E63329" strokeWidth="1.5" />
        <polygon points="-62,110 -54,107 -54,113" fill="#E63329" />
        <polygon points="62,110 54,107 54,113" fill="#E63329" />
        <text x="0" y="130" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#E63329">
          d
        </text>
      </g>

      <text x="140" y="330" textAnchor="middle" fontSize="12" fontStyle="italic" fill="#6B7280">
        Vista de frente
      </text>

      {/* ============ EJE CON DENTADO ============ */}
      <g transform="translate(430, 160)">
        <rect x="-90" y="-22" width="35" height="44" fill="white" stroke="#1E3A6E" strokeWidth="2" />

        <rect x="-55" y="-38" width="60" height="76" fill="white" stroke="#1E3A6E" strokeWidth="2" />
        <line x1="-55" y1="-25" x2="5" y2="-25" stroke="#1E3A6E" strokeWidth="1.5" />
        <line x1="-55" y1="0" x2="5" y2="0" stroke="#1E3A6E" strokeWidth="1.5" />
        <line x1="-55" y1="25" x2="5" y2="25" stroke="#1E3A6E" strokeWidth="1.5" />

        <rect x="5" y="-22" width="35" height="44" fill="white" stroke="#1E3A6E" strokeWidth="2" />

        <rect x="40" y="-15" width="50" height="30" fill="white" stroke="#1E3A6E" strokeWidth="2" />
        {[-10, -5, 0, 5, 10].map((y) => (
          <line key={y} x1="40" y1={y} x2="90" y2={y} stroke="#1E3A6E" strokeWidth="1.5" />
        ))}

        <line x1="-55" y1="-55" x2="5" y2="-55" stroke="#16A34A" strokeWidth="1.5" />
        <line x1="-55" y1="-60" x2="-55" y2="-50" stroke="#16A34A" strokeWidth="1.5" />
        <line x1="5" y1="-60" x2="5" y2="-50" stroke="#16A34A" strokeWidth="1.5" />
        <polygon points="-55,-55 -47,-58 -47,-52" fill="#16A34A" />
        <polygon points="5,-55 -3,-58 -3,-52" fill="#16A34A" />
        <text x="-25" y="-63" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#16A34A">
          L
        </text>
      </g>

      <text x="430" y="330" textAnchor="middle" fontSize="12" fontStyle="italic" fill="#6B7280">
        Vista del eje
      </text>
    </svg>
  )
}