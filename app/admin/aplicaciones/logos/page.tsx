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
  // Subida masiva: el nombre de cada archivo tiene que ser el de la marca (sin importar mayúsculas, tildes, espacios ni símbolos).
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const [progreso, setProgreso] = useState('');
  const [informe, setInforme] = useState<string[]>([]);
  async function subirLote(files: FileList | null) {
    if (!files || !files.length) return;
    const lista = Array.from(files);
    const mapa = new Map(marcas.map(m => [norm(m.marca), m.marca]));
    const res: string[] = [];
    for (let i = 0; i < lista.length; i++) {
      const f = lista[i];
      setProgreso(`Subiendo ${i + 1} de ${lista.length}...`);
      const marca = mapa.get(norm(f.name.replace(/\.[^.]+$/, '')));
      if (!marca) { res.push(`NO COINCIDE: ${f.name} (no se parece a ninguna marca de la guía)`); continue; }
      const fd = new FormData(); fd.append('file', f); fd.append('marca', marca);
      const r = await fetch('/api/marcas-logos', { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      res.push(r.ok ? `OK: ${marca}` : `ERROR: ${marca} - ${j.error || 'Error ' + r.status}`);
    }
    setProgreso(''); setInforme(res); cargar();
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
      <div className="card space-y-3">
        <div>
          <div className="font-medium">Subir varios logos juntos</div>
          <p className="text-sm text-slate-500">Elegí todos los archivos a la vez. El nombre de cada archivo tiene que ser el de la marca (por ejemplo <code>scania.png</code> o <code>ford-new-holland.png</code>); si ya tenía logo, se reemplaza.</p>
        </div>
        {progreso ? <div className="text-sm text-slate-500">{progreso}</div> : (
          <label className="btn-ghost text-sm border border-slate-300 px-3 py-2 cursor-pointer inline-block">
            Elegir archivos...
            <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="hidden"
              onChange={e => { subirLote(e.target.files); e.target.value = ''; }} />
          </label>
        )}
        {informe.length > 0 && (
          <ul className="text-xs space-y-0.5 max-h-56 overflow-auto">
            {informe.map((l, i) => <li key={i} className={l.startsWith('OK') ? 'text-green-700' : 'text-red-600'}>{l}</li>)}
          </ul>
        )}
      </div>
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
