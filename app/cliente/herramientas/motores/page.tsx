'use client';
import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import BotonVolver from '../../components/BotonVolver';
import BotonImprimir from '../../components/BotonImprimir';

export default function MotoresPage() {
  const supabase = createClient();

  // Inputs
  const [cantidadMotores, setCantidadMotores] = useState(1);
  const [potenciaNecesaria, setPotenciaNecesaria] = useState(5);
  const [rpmNecesarias, setRpmNecesarias] = useState(2000);
  const [presion, setPresion] = useState(150);
  const [caudal, setCaudal] = useState(38);
  const [reduccion, setReduccion] = useState(1);
  const [rendimientoMec, setRendimientoMec] = useState(0.85);

  // Unidades
  const [unidadPotencia, setUnidadPotencia] = useState('HP');
  const [unidadPresion, setUnidadPresion] = useState('bar');
  const [unidadCaudal, setUnidadCaudal] = useState('L/min');
  const [unidadTorque, setUnidadTorque] = useState('Kgfm');

  // Catálogo
  const [motores, setMotores] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Resultados
  const [resultado, setResultado] = useState<any>(null);

  // Factores
  const factorPotencia: Record<string, number> = { 'HP': 0.7457, 'kW': 1, 'CV': 0.7355, 'W': 0.001 };
  const factorPresion: Record<string, number> = { 'bar': 1, 'MPa': 10, 'PSI': 0.0689476 };
  const factorCaudal: Record<string, number> = { 'L/min': 1, 'cm³/min': 0.001, 'm³/h': 1000 / 60, 'Gal/min': 3.78541 };
  const factorTorque: Record<string, number> = { 'Kgfm': 1, 'Nm': 9.80665, 'Lbf·ft': 7.23301 };
  const factorPotenciaSalida: Record<string, number> = { 'HP': 1 / 0.7457, 'kW': 1, 'CV': 1 / 0.7355, 'W': 1000 };
  const factorCaudalSalida: Record<string, number> = { 'L/min': 1, 'cm³/min': 1000, 'm³/h': 60 / 1000, 'Gal/min': 1 / 3.78541 };

  useEffect(() => {
    supabase.from('motores').select('*').eq('activo', true).order('grupo')
      .then(({ data }) => {
        if (data) setMotores(data);
        setLoading(false);
      });
  }, []);

  const calcular = () => {
    const potKW = potenciaNecesaria * factorPotencia[unidadPotencia];
    const presBar = presion * factorPresion[unidadPresion];
    const caudLmin = caudal * factorCaudal[unidadCaudal];

    // Torque necesario
    const potenciaW = potKW * 1000;
    const omega = (rpmNecesarias * 2 * Math.PI) / 60;
    const torqueNecesarioNm = potenciaW / omega;
    const torqueNecesario = (torqueNecesarioNm * 0.10197) / cantidadMotores;
    const torqueConReduccion = torqueNecesario * reduccion;

    const tablaResultados = motores.map((m) => {
      const desp = m.desplazamiento_cm3rev;

      // Cálculos por motor
      const torqueMotorNm = (desp * presBar * rendimientoMec) / (20 * Math.PI);
      const torqueMotorKgfm = torqueMotorNm * 0.10197;
      const rpmCaudal = (caudLmin / desp) * 1000 * 0.86;
      const caudalNecesario = (desp * rpmNecesarias * 0.001) / 0.86 / reduccion;
      const potenciaErogadaKW = (caudalNecesario * presBar) / 600;

      // Conversiones
      const potenciaErogada = potenciaErogadaKW * factorPotenciaSalida[unidadPotencia];
      const caudalNecesarioOut = caudalNecesario * factorCaudalSalida[unidadCaudal];
      const torqueMotorOut = torqueMotorKgfm * factorTorque[unidadTorque];

      // Estados
      const ratioTorque = torqueMotorKgfm / torqueConReduccion;
      const estadoTorque = ratioTorque >= 1 ? 'ok' : ratioTorque >= 0.9 ? 'warn' : 'fail';
      const estadoRpm = rpmCaudal < 3000 ? 'ok' : rpmCaudal <= 3500 ? 'warn' : 'fail';

      return {
        id: m.id,
        grupo: m.grupo,
        caudal: m.caudal_lmin,
        desplazamiento: desp,
        torqueMotor: torqueMotorOut,
        rpmCaudal,
        caudalNecesario: caudalNecesarioOut,
        potenciaErogada,
        caudalNecesarioBase: caudalNecesario,
        estados: { torque: estadoTorque, rpm: estadoRpm, caudal: 'pending', potencia: 'pending' },
      };
    });

    // Lógica de caudal (el más cercano es verde)
    const caudalTrabajoBase = caudLmin;
    let masCercano: string | null = null;
    let distanciaMin = Infinity;
    tablaResultados.forEach((row) => {
      const dist = Math.abs(row.caudalNecesarioBase - caudalTrabajoBase);
      if (dist < distanciaMin) { distanciaMin = dist; masCercano = row.id; }
    });

    const limiteInferior = caudalTrabajoBase * 0.8;
    const limiteSuperior = caudalTrabajoBase * 1.2;

    tablaResultados.forEach((row) => {
      if (row.id === masCercano) row.estados.caudal = 'ok';
      else if (row.caudalNecesarioBase >= limiteInferior && row.caudalNecesarioBase <= limiteSuperior) row.estados.caudal = 'warn';
      else row.estados.caudal = 'fail';

      const ratioPot = row.potenciaErogada / potenciaNecesaria;
      if (ratioPot >= 0.95) row.estados.potencia = ratioPot >= 1 ? 'ok' : 'warn';
      else row.estados.potencia = 'fail';
    });

    setResultado({
      torqueNecesario: torqueNecesario * factorTorque[unidadTorque],
      torqueConReduccion: torqueConReduccion * factorTorque[unidadTorque],
      tabla: tablaResultados,
    });
  };

  const reset = () => {
    setCantidadMotores(1); setPotenciaNecesaria(5); setRpmNecesarias(2000);
    setPresion(150); setCaudal(38); setReduccion(1); setRendimientoMec(0.85);
    setResultado(null);
  };

  const cotizar = () => {
    if (!resultado) return;
    const telefono = '5491100000000';
    const msg = encodeURIComponent(
      `Hola, necesito cotizar un motor hidráulico:\n\n` +
      `- Potencia requerida: ${potenciaNecesaria} ${unidadPotencia}\n` +
      `- RPM necesarias: ${rpmNecesarias}\n` +
      `- Presión: ${presion} ${unidadPresion}\n` +
      `- Caudal: ${caudal} ${unidadCaudal}\n` +
      `- Torque requerido: ${resultado.torqueConReduccion.toFixed(2)} ${unidadTorque}\n\n` +
      `Por favor, indíquenme qué modelo me conviene.`
    );
    window.open(`https://wa.me/${telefono}?text=${msg}`, '_blank');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex gap-4 mb-4">
        <BotonVolver href="/cliente/herramientas" />
        <BotonImprimir />
      </div>
      
      <h1 className="text-2xl font-bold text-brand mb-1">⚙️ Motores Hidráulicos</h1>
      <p className="text-sm text-slate-500 mb-6">Seleccioná el motor orbital ideal según tus requerimientos.</p>

      {/* Inputs */}
      <div className="card mb-4">
        <h2 className="font-semibold text-brand mb-4">Datos de entrada</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-medium">Cantidad de motores</label>
            <input type="number" value={cantidadMotores} onChange={(e) => setCantidadMotores(Number(e.target.value))} className="input" min="1" />
          </div>
          <div>
            <label className="text-sm font-medium">Potencia necesaria</label>
            <div className="flex gap-2">
              <input type="number" value={potenciaNecesaria} onChange={(e) => setPotenciaNecesaria(Number(e.target.value))} className="input" step="0.1" />
              <select value={unidadPotencia} onChange={(e) => setUnidadPotencia(e.target.value)} className="input w-24">
                {Object.keys(factorPotencia).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">RPM necesarias</label>
            <input type="number" value={rpmNecesarias} onChange={(e) => setRpmNecesarias(Number(e.target.value))} className="input" step="10" />
          </div>
          <div>
            <label className="text-sm font-medium">Presión de trabajo</label>
            <div className="flex gap-2">
              <input type="number" value={presion} onChange={(e) => setPresion(Number(e.target.value))} className="input" step="1" />
              <select value={unidadPresion} onChange={(e) => setUnidadPresion(e.target.value)} className="input w-24">
                {Object.keys(factorPresion).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">Caudal de trabajo</label>
            <div className="flex gap-2">
              <input type="number" value={caudal} onChange={(e) => setCaudal(Number(e.target.value))} className="input" step="1" />
              <select value={unidadCaudal} onChange={(e) => setUnidadCaudal(e.target.value)} className="input w-24">
                {Object.keys(factorCaudal).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">Reducción</label>
            <input type="number" value={reduccion} onChange={(e) => setReduccion(Number(e.target.value))} className="input" min="1" step="0.1" />
          </div>
          <div>
            <label className="text-sm font-medium">Rendimiento mecánico</label>
            <input type="number" value={rendimientoMec} onChange={(e) => setRendimientoMec(Number(e.target.value))} className="input" min="0.1" max="1" step="0.01" />
          </div>
          <div>
            <label className="text-sm font-medium">Unidad de torque</label>
            <select value={unidadTorque} onChange={(e) => setUnidadTorque(e.target.value)} className="input">
              {Object.keys(factorTorque).map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={calcular} className="btn-primary flex-1">Calcular y Comparar</button>
          <button onClick={reset} className="btn-ghost">Reiniciar</button>
        </div>
      </div>

      {/* Resultados */}
      {resultado && (
        <>
          <div className="card mb-4">
            <h2 className="font-semibold text-brand mb-4">Requerimientos del Sistema</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ResultadoFila label="🔄 Torque necesario" valor={`${resultado.torqueNecesario.toFixed(2)} ${unidadTorque}`} />
              <ResultadoFila label="🔄 Torque con reducción" valor={`${resultado.torqueConReduccion.toFixed(2)} ${unidadTorque}`} />
            </div>
          </div>

          <div className="card mb-4">
            <h2 className="font-semibold text-brand mb-4">Comparativa de Motores</h2>
            {loading ? <p className="text-slate-500">Cargando catálogo...</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-600">
                      <th className="py-2 px-2">Grupo</th>
                      <th className="py-2 px-2">Caudal</th>
                      <th className="py-2 px-2">Desplaz.</th>
                      <th className="py-2 px-2">Torque ({unidadTorque})</th>
                      <th className="py-2 px-2">RPM</th>
                      <th className="py-2 px-2">Caudal Nec.</th>
                      <th className="py-2 px-2">Potencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.tabla.map((row: any) => (
                      <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2 px-2 font-semibold text-brand">{row.grupo}</td>
                        <td className="py-2 px-2">{row.caudal}</td>
                        <td className="py-2 px-2">{row.desplazamiento}</td>
                        <td className={`py-2 px-2 font-medium rounded ${getColorClass(row.estados.torque)}`}>{row.torqueMotor.toFixed(2)}</td>
                        <td className={`py-2 px-2 font-medium rounded ${getColorClass(row.estados.rpm)}`}>{row.rpmCaudal.toFixed(0)}</td>
                        <td className={`py-2 px-2 font-medium rounded ${getColorClass(row.estados.caudal)}`}>{row.caudalNecesario.toFixed(2)} {unidadCaudal}</td>
                        <td className={`py-2 px-2 font-semibold rounded ${getColorClass(row.estados.potencia)}`}>{row.potenciaErogada.toFixed(2)} {unidadPotencia}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600">
              <div className="flex items-center gap-2"><span className="w-4 h-4 rounded bg-green-100 border border-green-300"></span> Cumple</div>
              <div className="flex items-center gap-2"><span className="w-4 h-4 rounded bg-yellow-100 border border-yellow-300"></span> Al límite</div>
              <div className="flex items-center gap-2"><span className="w-4 h-4 rounded bg-red-100 border border-red-300"></span> No cumple</div>
            </div>
          </div>

          <button onClick={cotizar} className="btn-primary w-full py-3 text-base bg-green-600 hover:bg-green-700 flex items-center justify-center gap-2">
            💬 Cotizar motor por WhatsApp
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

function getColorClass(estado: string) {
  switch (estado) {
    case 'ok': return 'bg-green-100 text-green-800';
    case 'warn': return 'bg-yellow-100 text-yellow-800';
    case 'fail': return 'bg-red-100 text-red-800';
    default: return '';
  }
}