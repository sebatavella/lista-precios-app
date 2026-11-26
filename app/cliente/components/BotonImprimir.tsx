'use client';

export default function BotonImprimir() {
  return (
    <button 
      onClick={() => window.print()} 
      className="btn-ghost border border-slate-300 inline-flex items-center gap-2 text-sm"
    >
      🖨️ Imprimir Resultados
    </button>
  );
}