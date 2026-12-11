'use client';
import { useEffect, useState } from 'react';

type M = { marca: string; logo_url: string | null };

export default function LogosMarcasPage() {
  const [marcas, setMarcas] = useState<M[]>([]);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [error, setError] = useState('');

  const cargar = () => fetch('/api/marcas-logos').then(r => r.json()).then(j => setMarcas(j.marcas ?? []));
  useEffect(() => { cargar(); }, []);

  async function subir(marca: string, file: File | undefined) {
    if (!file) return;
    setOcupada(marca); setError('');
    const fd = new FormData(); fd.append('file', file); fd.append('marca', marca);
    const res = await fetch('/api/marcas-logos', { method: 'POST', body: fd });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) setError(`${marca}: ${j.error || 'Error ' + res.status}`);
    setOcupada(null); cargar();
  }
  async function quitar(marca: string) {
    if (!confirm(`¿Quitar el logo de ${marca}?`)) return;
    await fetch('/api/marcas-logos', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ marca }) });
    cargar();
  }

  const con = marcas.filter(m => m.logo_url).length;
  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Logos de marcas</h1>
        <p className="text-sm text-slate-500 mt-1">
          Logo de cada marca de la guía "Buscar por aplicación". Mejor PNG o WEBP con fondo transparente, hasta 2 MB.
          Las marcas sin logo se muestran solo con el nombre. ({con} de {marcas.length} con logo)
        </p>
      </div>
      {error && <div className="card text-sm text-red-600">{error}</div>}
      <div className="card">
        <ul className="divide-y divide-slate-100">
          {marcas.map(m => (
            <li key={m.marca} className="flex items-center gap-4 py-3">
              <div className="w-24 h-12 bg-white border border-slate-200 rounded flex items-center justify-center overflow-hidden">
                {m.logo_url ? <img src={m.logo_url} alt={m.marca} className="max-h-10 max-w-[88px] object-contain" /> : <span className="text-slate-300 text-xs">sin logo</span>}
              </div>
              <div className="flex-1 font-medium">{m.marca}</div>
              {ocupada === m.marca ? <span className="text-sm text-slate-500">Subiendo...</span> : (
                <>
                  <label className="btn-ghost text-xs border border-slate-300 px-3 py-1.5 cursor-pointer">
                    {m.logo_url ? 'Cambiar' : 'Subir logo'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                      onChange={e => { subir(m.marca, e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  {m.logo_url && <button onClick={() => quitar(m.marca)} className="text-xs text-red-600 hover:underline">Quitar</button>}
                </>
              )}
            </li>))}
        </ul>
      </div>
    </div>
  );
}
