'use client';
import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';

type Reg = {
  id: string; veh_marca: string | null; veh_modelo: string | null; caja_marca: string | null; caja_modelo: string | null;
  toma_linea: string | null; toma_aplic: string | null; cod_nir: string | null; cod_alternativa: string | null;
  sku: string | null; cod_m: string | null; observaciones: string | null; sku_ok: boolean | null;
};
const CAMPOS: [keyof Reg, string][] = [
  ['veh_marca', 'Marca del vehículo'], ['veh_modelo', 'Modelo del vehículo'], ['caja_marca', 'Marca de la caja'], ['caja_modelo', 'Modelo de la caja'],
  ['toma_linea', 'Línea de toma'], ['toma_aplic', 'Aplicación / código toma'], ['cod_nir', 'Código NIR'], ['cod_alternativa', 'Alternativa'],
  ['sku', 'Código Hydrom (18.xxx.xxx.xxx)'], ['cod_m', 'Código M'], ['observaciones', 'Observaciones'],
];
const POR_VEZ = 100;

export default function AdminTomasPage() {
  const [regs, setRegs] = useState<Reg[]>([]);
  const [cargando, setCargando] = useState(true);
  const [q, setQ] = useState('');
  const [ver, setVer] = useState(POR_VEZ);
  const [mostrarNir, setMostrarNir] = useState<boolean | null>(null);
  const [form, setForm] = useState<Partial<Reg> | null>(null);
  const [errForm, setErrForm] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [imp, setImp] = useState<{ nombre: string; filas: any[] } | null>(null);
  const [modoImp, setModoImp] = useState<'agregar' | 'reemplazar'>('agregar');
  const [msg, setMsg] = useState('');

  const cargar = async () => {
    setCargando(true);
    const r = await fetch('/api/tomas').then(r => r.json()).catch(() => ({}));
    setRegs(r.registros ?? []); setCargando(false);
  };
  useEffect(() => {
    cargar();
    fetch('/api/tomas-config').then(r => r.json()).then(j => setMostrarNir(j.mostrar_nir)).catch(() => {});
  }, []);

  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!t.length) return regs;
    return regs.filter(r => { const h = CAMPOS.map(([k]) => r[k] ?? '').join(' ').toLowerCase(); return t.every(x => h.includes(x)); });
  }, [regs, q]);
  const sinProducto = regs.filter(r => r.sku && r.sku_ok === false).length;

  async function cambiarNir(v: boolean) {
    const res = await fetch('/api/tomas-config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mostrar_nir: v }) });
    if (res.ok) setMostrarNir(v); else setMsg('No se pudo guardar la opción de NIR.');
  }

  async function guardar() {
    if (!form) return;
    setGuardando(true); setErrForm('');
    const res = await fetch('/api/tomas', { method: form.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    const j = await res.json().catch(() => ({}));
    setGuardando(false);
    if (!res.ok) { setErrForm(j.error || 'No se pudo guardar'); return; }
    setForm(null); setMsg(form.id ? 'Registro actualizado.' : 'Registro agregado.'); cargar();
  }
  async function eliminar(r: Reg) {
    if (!confirm(`¿Eliminar este registro?\n${r.veh_marca ?? ''} ${r.veh_modelo ?? ''} · ${r.caja_marca ?? ''} ${r.caja_modelo ?? ''}\nNo se puede deshacer.`)) return;
    const res = await fetch('/api/tomas', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id }) });
    if (res.ok) { setMsg('Registro eliminado.'); cargar(); } else setMsg('No se pudo eliminar.');
  }

  async function leerArchivo(file: File | undefined) {
    if (!file) return;
    setMsg('');
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const filas = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      // Encabezados en minúscula y sin espacios
      const norm = filas.map(f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, '_'), v])));
      setImp({ nombre: file.name, filas: norm });
    } catch { setMsg('No se pudo leer el archivo. Usá un Excel (.xlsx) o un CSV.'); }
  }
  async function confirmarImport() {
    if (!imp) return;
    if (modoImp === 'reemplazar' && !confirm(`Se van a BORRAR los ${regs.length} registros actuales y cargar ${imp.filas.length} del archivo.\n¿Descargaste antes una copia con "Descargar Excel"?\nNo se puede deshacer.`)) return;
    setMsg('Importando...');
    const res = await fetch('/api/tomas/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filas: imp.filas, modo: modoImp }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(`${j.error || 'Error al importar'}${j.errores?.length ? ' — ' + j.errores.slice(0, 5).map((e: any) => `fila ${e.fila}: ${e.error}`).join(' | ') : ''}`); return; }
    setImp(null);
    setMsg(`Se cargaron ${j.cargados} registros${j.con_errores ? ` (${j.con_errores} filas con error se omitieron: ${j.errores.slice(0, 3).map((e: any) => `fila ${e.fila}`).join(', ')}...)` : ''}.`);
    cargar();
  }

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Tomas de fuerza</h1>
          <p className="text-sm text-slate-500">{regs.length} registros{sinProducto > 0 && <> · <span className="text-amber-600">{sinProducto} con código Hydrom sin producto activo</span></>}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button className="btn-primary" onClick={() => { setErrForm(''); setForm({}); }}>+ Agregar registro</button>
          <a href="/api/tomas/export" className="btn-ghost border border-slate-300">⬇️ Descargar Excel</a>
          <label className="btn-ghost border border-slate-300 cursor-pointer">⬆️ Importar archivo
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { leerArchivo(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
      </div>

      {msg && <div className="card text-sm text-slate-700">{msg}</div>}

      {imp && (
        <div className="card space-y-3 border-brand">
          <div className="font-medium">Archivo: {imp.nombre} — {imp.filas.length} filas</div>
          <div className="text-xs text-slate-500">Columnas que reconoce: veh_marca, veh_modelo, caja_marca, caja_modelo, toma_linea, toma_aplic, cod_nir, cod_alternativa (o cod_hydrom_nir), cod_hydrom, cod_m, observaciones. Sirve el CSV del programa anterior y el Excel que descarga esta pantalla.</div>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={modoImp === 'agregar'} onChange={() => setModoImp('agregar')} /> Agregar a los existentes</label>
            <label className="flex items-center gap-2"><input type="radio" checked={modoImp === 'reemplazar'} onChange={() => setModoImp('reemplazar')} /> Reemplazar todo</label>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary" onClick={confirmarImport}>Importar</button>
            <button className="btn-ghost" onClick={() => setImp(null)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="card flex items-center justify-between gap-4">
        <div>
          <div className="font-medium">Mostrar códigos NIR a los clientes</div>
          <div className="text-xs text-slate-500">Si lo desactivás, el selector muestra solo Hydrom, Alternativa y Código M.</div>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={mostrarNir ?? true} disabled={mostrarNir === null} onChange={e => cambiarNir(e.target.checked)} />
          {mostrarNir === false ? 'Ocultos' : 'Visibles'}
        </label>
      </div>

      <input className="input" placeholder="Buscar (marca, modelo, caja, código...)" value={q} onChange={e => { setQ(e.target.value); setVer(POR_VEZ); }} />

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500 bg-slate-50"><tr>
            <th className="py-2 px-3">Vehículo</th><th className="px-3">Caja</th><th className="px-3">Toma</th><th className="px-3">Códigos</th><th className="px-3">Observaciones</th><th className="px-3"></th></tr></thead>
          <tbody>
            {cargando && <tr><td colSpan={6} className="p-6 text-center text-slate-400">Cargando...</td></tr>}
            {!cargando && filtrados.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">Sin resultados.</td></tr>}
            {filtrados.slice(0, ver).map(r => (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="py-2 px-3"><b>{r.veh_marca}</b> {r.veh_modelo}</td>
                <td className="px-3">{r.caja_marca} {r.caja_modelo}</td>
                <td className="px-3 whitespace-nowrap">{[r.toma_linea, r.toma_aplic].filter(Boolean).join(' · ')}</td>
                <td className="px-3 text-xs space-y-0.5">
                  {r.cod_nir && <div>NIR: {r.cod_nir}</div>}
                  {r.cod_alternativa && <div>Alt: {r.cod_alternativa}</div>}
                  {r.sku && <div className={r.sku_ok === false ? 'text-amber-600' : ''}>Hydrom: {r.sku}{r.sku_ok === false ? ' ⚠ sin producto' : ''}</div>}
                  {r.cod_m && <div>M: {r.cod_m}</div>}
                </td>
                <td className="px-3 text-xs text-slate-500 max-w-[220px]">{r.observaciones}</td>
                <td className="px-3 whitespace-nowrap">
                  <button className="text-xs text-brand hover:underline mr-3" onClick={() => { setErrForm(''); setForm(r); }}>Editar</button>
                  <button className="text-xs text-red-600 hover:underline" onClick={() => eliminar(r)}>Eliminar</button>
                </td>
              </tr>))}
          </tbody>
        </table>
        {filtrados.length > ver && <div className="p-3 text-center"><button className="btn-ghost" onClick={() => setVer(v => v + POR_VEZ)}>Ver más ({filtrados.length - ver} restantes)</button></div>}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 overflow-y-auto" onClick={() => setForm(null)}>
          <div className="bg-white rounded-xl p-5 w-full max-w-xl space-y-4 mt-8" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg">{form.id ? 'Editar registro' : 'Agregar registro'}</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {CAMPOS.map(([k, label]) => (
                <label key={k} className={`block text-xs font-semibold uppercase text-slate-500 ${k === 'observaciones' ? 'sm:col-span-2' : ''}`}>{label}
                  <input className="input mt-1 normal-case font-normal text-slate-900" value={(form[k] as string) ?? ''} onChange={e => setForm({ ...form, [k]: e.target.value })} />
                </label>))}
            </div>
            {errForm && <div className="text-sm text-red-600">{errForm}</div>}
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
              <button className="btn-primary" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
