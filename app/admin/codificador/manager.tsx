'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  VCE40, codigoVCE, faltantesVCE, siguienteSku, comandoLlevaVoltaje, decodificarVCE, skuValidoVCE, type ConfigVCE,
} from '@/lib/codificador';

type Reg = { sku: string; codigo: string | null; nota: string | null; created_at: string };
type Prod = { sku: string; nombre: string; codigo_configurador: string | null; activo: boolean };

export default function CodificadorManager({ registro, productos, esAdmin }: { registro: Reg[]; productos: Prod[]; esAdmin: boolean }) {
  const router = useRouter();
  const [tapa, setTapa] = useState<string>(VCE40.tapaEstandar);
  const [comando, setComando] = useState('');
  const [voltaje, setVoltaje] = useState('');
  const [n, setN] = useState(1);
  const [cuerpos, setCuerpos] = useState<{ tipo: string; adicional: string }[]>([{ tipo: '', adicional: 'SIN' }]);
  const [nota, setNota] = useState('');
  const [skuManual, setSkuManual] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dec, setDec] = useState('');
  const [csv, setCsv] = useState('');
  const [verImport, setVerImport] = useState(false);

  function cambiarN(v: number) {
    setN(v);
    setCuerpos(prev => Array.from({ length: v }, (_, i) => prev[i] ?? { tipo: '', adicional: 'SIN' }));
  }
  const cfg: ConfigVCE = { tapa, comando, voltaje: comandoLlevaVoltaje(comando) ? voltaje : '', cuerpos };
  const faltan = faltantesVCE(cfg);
  const codigo = faltan.length ? '' : codigoVCE(cfg);

  const usados = useMemo(() => [...registro.map(r => r.sku), ...productos.map(p => p.sku)], [registro, productos]);
  const existente = useMemo(() => {
    if (!codigo) return null;
    return registro.find(r => r.codigo === codigo)?.sku ?? productos.find(p => p.codigo_configurador === codigo)?.sku ?? null;
  }, [codigo, registro, productos]);
  const sug = useMemo(() => siguienteSku(VCE40.prefijoSku, n, usados), [n, usados]);

  async function reservar() {
    setBusy(true); setMsg(null);
    const res = await fetch('/api/codificador', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: cfg, sku: skuManual.trim() || undefined, nota }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, t: j.error ?? 'Error' });
    setMsg({ ok: true, t: `Reservado ${j.sku}` }); setSkuManual(''); setNota('');
    router.refresh();
  }
  async function anular(sku: string) {
    if (!confirm(`¿Anular la reserva de ${sku}? Queda registrado en la bitácora.`)) return;
    const res = await fetch('/api/codificador', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sku }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return alert(j.error ?? 'Error');
    router.refresh();
  }
  async function importar() {
    const res = await fetch('/api/codificador/importar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto: csv }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return alert(j.error ?? 'Error');
    alert(`Agregados: ${j.agregados}` + (j.rechazadas?.length ? `\nRechazados (${j.rechazadas.length}):\n` + j.rechazadas.slice(0, 15).map((r: any) => `• ${r.linea} → ${r.motivo}`).join('\n') : ''));
    setCsv(''); router.refresh();
  }

  // Decodificador
  const decOut = useMemo(() => {
    const v = dec.trim().toUpperCase(); if (!v) return null;
    const s = skuValidoVCE(v);
    if (s) {
      const r = registro.find(x => x.sku === v); const p = productos.find(x => x.sku === v);
      const codigoSku = r?.codigo ?? p?.codigo_configurador ?? null;
      const d = codigoSku ? decodificarVCE(codigoSku) : null;
      return { titulo: `${v}: 9 = válvula · 134 = VCE 40 armada · ${s.cuerpos} cuerpo${s.cuerpos > 1 ? 's' : ''} · consecutivo ${String(s.consecutivo).padStart(3, '0')}`,
        extra: codigoSku ? codigoSku : (r || p ? 'Existe, pero todavía sin código del configurador.' : 'No figura ni en el registro ni en la lista.'), lineas: d?.texto ?? [], errores: d?.errores ?? [] };
    }
    const d = decodificarVCE(v);
    if (d) return { titulo: v, extra: '', lineas: d.texto, errores: d.errores };
    return { titulo: 'Formato no reconocido (hoy solo VCE 40).', extra: '', lineas: [], errores: [] };
  }, [dec, registro, productos]);

  const enLista = (sku: string) => productos.some(p => p.sku === sku);
  const filas = useMemo(() => {
    const m = new Map<string, { sku: string; codigo: string | null; nota: string | null; reg: boolean; prod?: Prod }>();
    registro.forEach(r => m.set(r.sku, { sku: r.sku, codigo: r.codigo, nota: r.nota, reg: true }));
    productos.forEach(p => { const e = m.get(p.sku); if (e) e.prod = p; else m.set(p.sku, { sku: p.sku, codigo: p.codigo_configurador, nota: null, reg: false, prod: p }); });
    return [...m.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  }, [registro, productos]);

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h2 className="font-semibold">1. Configuración (VCE 40)</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <div><label className="text-xs">Tapa de entrada</label>
            <select className="input" value={tapa} onChange={e => setTapa(e.target.value)}>
              {VCE40.tapas.map(t => <option key={t.id} value={t.id}>{t.id} · {t.label}</option>)}</select></div>
          <div><label className="text-xs">Comando</label>
            <select className="input" value={comando} onChange={e => { setComando(e.target.value); if (!comandoLlevaVoltaje(e.target.value)) setVoltaje(''); }}>
              <option value="">— elegir —</option>{VCE40.comandos.map(c => <option key={c.id} value={c.id}>{c.id} · {c.label}</option>)}</select></div>
          <div><label className="text-xs">Voltaje</label>
            <select className="input" value={voltaje} disabled={!comandoLlevaVoltaje(comando)} onChange={e => setVoltaje(e.target.value)}>
              <option value="">{comandoLlevaVoltaje(comando) ? '— elegir —' : 'no aplica'}</option>{VCE40.voltajes.map(v => <option key={v}>{v}</option>)}</select></div>
          <div><label className="text-xs">Cuerpos</label>
            <select className="input" value={n} onChange={e => cambiarN(+e.target.value)}>
              {Array.from({ length: VCE40.maxCuerpos }, (_, i) => i + 1).map(i => <option key={i}>{i}</option>)}</select></div>
        </div>
        {cuerpos.map((c, i) => (
          <div key={i} className="grid grid-cols-3 gap-2 items-end border-t border-dashed border-slate-200 pt-2">
            <div className="text-sm font-medium">Cuerpo {i + 1}</div>
            <div><label className="text-xs">Tipo</label>
              <select className="input" value={c.tipo} onChange={e => setCuerpos(cuerpos.map((x, j) => j === i ? { ...x, tipo: e.target.value } : x))}>
                <option value="">— elegir —</option>{VCE40.cuerpos.map(o => <option key={o.id} value={o.id}>{o.id} · {o.label}</option>)}</select></div>
            <div><label className="text-xs">Adicional</label>
              <select className="input" value={c.adicional} onChange={e => setCuerpos(cuerpos.map((x, j) => j === i ? { ...x, adicional: e.target.value } : x))}>
                {VCE40.adicionales.map(o => <option key={o.id} value={o.id}>{o.id} · {o.label}</option>)}</select></div>
          </div>
        ))}
        <div><label className="text-xs">Nota (no cambia el código; ej. "alivio a 100 bar")</label>
          <input className="input" value={nota} onChange={e => setNota(e.target.value)} /></div>
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">2. Resultado</h2>
        <div className="text-xs text-slate-500">Código para el configurador</div>
        <div className="font-mono bg-slate-100 p-3 rounded break-all">{codigo || <span className="text-slate-500">Falta elegir: {faltan.join(', ')}</span>}</div>
        {codigo && (
          <>
            <div className="text-xs text-slate-500">SKU</div>
            {existente ? (
              <div className="text-2xl font-mono font-bold text-brand">{existente} <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full align-middle">ya existe</span></div>
            ) : (
              <>
                <div className="text-2xl font-mono font-bold text-brand">{skuManual.trim() || sug.sku} <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full align-middle">nuevo</span></div>
                {sug.libres.length > 0 && <div className="text-xs text-slate-500">Números libres en este grupo: {sug.libres.map(l => l.slice(-3)).join(', ')} (podés escribir uno abajo)</div>}
                <div className="flex gap-2 items-end flex-wrap">
                  <div className="w-56"><label className="text-xs">SKU manual (opcional)</label>
                    <input className="input font-mono" value={skuManual} onChange={e => setSkuManual(e.target.value)} placeholder={sug.sku} /></div>
                  <button className="btn-primary" disabled={busy} onClick={reservar}>{busy ? 'Reservando...' : 'Reservar este SKU'}</button>
                </div>
              </>
            )}
          </>
        )}
        {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.t}</p>}
        <p className="text-xs text-slate-500">Reservar deja el SKU y su código registrados (y asignados al producto si ya está en la lista). El precio y la descripción se cargan al importar la lista.</p>
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">Decodificar un SKU o código</h2>
        <input className="input font-mono" placeholder="9.134.020.001  o  VCE40-AL-ME_24V-2S-PAT_SIN/PAT_SIN-STD" value={dec} onChange={e => setDec(e.target.value)} />
        {decOut && (
          <div className="text-sm space-y-1">
            <div className="font-medium">{decOut.titulo}</div>
            {decOut.extra && <div className="font-mono text-xs break-all">{decOut.extra}</div>}
            {decOut.lineas.map((l, i) => <div key={i}>{l}</div>)}
            {decOut.errores.map((e, i) => <div key={i} className="text-red-600">⚠ {e}</div>)}
          </div>
        )}
      </div>

      <div className="card space-y-2">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <h2 className="font-semibold">Registro de SKU VCE 40 ({filas.length})</h2>
          <div className="flex gap-2">
            <a href="/api/codificador/export" download className="btn-ghost border border-slate-300 text-sm">📥 Exportar CSV</a>
            {esAdmin && <button className="btn-ghost border border-slate-300 text-sm" onClick={() => setVerImport(!verImport)}>Cargar varios</button>}
          </div>
        </div>
        {verImport && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500">Pegá líneas <span className="font-mono">sku,codigo,nota</span> (el código puede ir vacío). Se validan contra las opciones.</p>
            <textarea className="input font-mono text-xs h-32" value={csv} onChange={e => setCsv(e.target.value)} />
            <button className="btn-primary" disabled={!csv.trim()} onClick={importar}>Importar</button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-1">SKU</th><th>Código del configurador</th><th>En la lista de precios</th><th>Nota</th><th /></tr></thead>
            <tbody>
              {filas.map(f => (
                <tr key={f.sku} className="border-t border-slate-100">
                  <td className="py-1 font-mono text-xs">{f.sku}</td>
                  <td className="font-mono text-xs break-all">{f.codigo ?? <span className="text-slate-400">— sin código —</span>}</td>
                  <td className="text-xs">{enLista(f.sku) ? (f.prod?.activo ? '✅ activo' : '⏸ inactivo') : '❌ falta cargarlo'}</td>
                  <td className="text-xs">{f.nota}</td>
                  <td>{esAdmin && f.reg && <button className="text-xs text-red-600 underline" onClick={() => anular(f.sku)}>anular</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
