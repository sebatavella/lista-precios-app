'use client';
import { useEffect, useMemo, useState } from 'react';
import { TIPOS_EVENTUAL } from '@/lib/tiposEventual';
import BejermanFicha, { pesos } from '@/app/components/BejermanFicha';
import { BadgeCategoria } from '@/app/components/Salud';

type Vendedor = { id: string; nombre: string; activo: boolean };
type Usuario = { id: string; email: string; nombre: string | null; rol: string; cuenta_id: string | null };
type Cuenta = {
  id: string; nombre: string; razon_social: string | null; codigo_bejerman: string | null; codigo_prueba: string | null; cuit: string | null;
  direccion: string | null; localidad: string | null; provincia: string | null; zona: string | null;
  telefono: string | null; email: string | null; contacto: string | null; segmento: string | null;
  vendedor_id: string | null; vendedor_nombre: string | null; tipo_eventual: string | null; descuento_pct: number | null;
  activo: boolean; observaciones: string | null; sgc_id: string | null;
  usuarios: Array<{ id: string; email: string; nombre: string | null; activo: boolean }>;
  bejerman: { neto_12m: number; neto_anio: number; np_pendiente: number; ultima_fc: string | null } | null;
};

const VACIA = {
  id: '', nombre: '', razon_social: '', codigo_bejerman: '', codigo_prueba: '', cuit: '', direccion: '', localidad: '', provincia: '',
  zona: '', telefono: '', email: '', contacto: '', segmento: '', vendedor_id: '', tipo_eventual: '', descuento_pct: '' as any,
  activo: true, observaciones: '', categoria_manual: '',
};

const CAMPOS: Array<[keyof typeof VACIA, string]> = [
  ['nombre', 'Nombre (como lo conocen)'], ['razon_social', 'Razón social'], ['codigo_bejerman', 'Código Bejerman (Hydrom)'],
  ['codigo_prueba', 'Código en Prueba'],
  ['cuit', 'CUIT'], ['segmento', 'Segmento (OEM, DIST, CLIFI...)'], ['direccion', 'Dirección'],
  ['localidad', 'Localidad'], ['provincia', 'Provincia'], ['zona', 'Zona'],
  ['telefono', 'Teléfono'], ['email', 'Email'], ['contacto', 'Contacto'],
];

export default function CarteraManager({ vendedores, usuarios }: { vendedores: Vendedor[]; usuarios: Usuario[] }) {
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [bejActualizado, setBejActualizado] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroVend, setFiltroVend] = useState('');
  const [verInactivas, setVerInactivas] = useState(false);
  const [form, setForm] = useState<typeof VACIA | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [usuarioAVincular, setUsuarioAVincular] = useState('');
  const [vinculos, setVinculos] = useState<Record<string, string | null>>(
    () => Object.fromEntries(usuarios.map(u => [u.id, u.cuenta_id])));

  async function cargar() {
    setCargando(true);
    const r = await fetch('/api/cartera');
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setCuentas(j.cuentas ?? []); setBejActualizado(j.bejermanActualizado ?? null); }
    else alert('No se pudo cargar la cartera: ' + (j.error ?? r.status));
    setCargando(false);
  }
  useEffect(() => { cargar(); }, []);

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return cuentas.filter(c =>
      (verInactivas || c.activo) &&
      (!filtroVend || (filtroVend === 'ninguno' ? !c.vendedor_id : c.vendedor_id === filtroVend)) &&
      (!q || [c.nombre, c.razon_social, c.codigo_bejerman, c.codigo_prueba, c.cuit, c.localidad, c.zona]
        .some(x => String(x ?? '').toLowerCase().includes(q))));
  }, [cuentas, busca, filtroVend, verInactivas]);

  function editar(c: Cuenta | null) {
    setUsuarioAVincular('');
    if (!c) { setForm({ ...VACIA }); return; }
    const f: any = { ...VACIA };
    for (const k of Object.keys(VACIA)) f[k] = (c as any)[k] ?? (k === 'activo' ? true : '');
    setForm(f);
  }

  async function guardar() {
    if (!form) return;
    setGuardando(true);
    const r = await fetch('/api/cartera', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, id: form.id || undefined }),
    });
    const j = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) { alert('No se pudo guardar: ' + (j.error ?? r.status)); return; }
    setForm(null);
    cargar();
  }

  async function vincular(clienteId: string, cuentaId: string | null) {
    const r = await fetch('/api/cartera/vincular', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cliente_id: clienteId, cuenta_id: cuentaId }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert('No se pudo actualizar el vínculo: ' + (j.error ?? r.status)); return; }
    setVinculos(v => ({ ...v, [clienteId]: cuentaId }));
    setUsuarioAVincular('');
    cargar();
  }

  const tipoForm = TIPOS_EVENTUAL.find(t => t.id === form?.tipo_eventual);
  const cuentaForm = form?.id ? cuentas.find(c => c.id === form.id) : null;
  const libres = usuarios.filter(u => !vinculos[u.id]);
  const nombreTipo = (c: Cuenta) => TIPOS_EVENTUAL.find(t => t.id === c.tipo_eventual)?.nombre;

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[220px]">
          <label className="text-xs text-slate-500">Buscar</label>
          <input className="input" placeholder="Nombre, razón social, código, CUIT, localidad o zona"
                 value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-slate-500">Vendedor</label>
          <select className="input" value={filtroVend} onChange={e => setFiltroVend(e.target.value)}>
            <option value="">Todos</option>
            <option value="ninguno">Sin vendedor</option>
            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
        </div>
        <label className="text-sm flex items-center gap-2 pb-2">
          <input type="checkbox" checked={verInactivas} onChange={e => setVerInactivas(e.target.checked)} /> Ver inactivos
        </label>
        <button className="btn-primary" onClick={() => editar(null)}>+ Nueva ficha</button>
      </div>

      <div className="card overflow-x-auto p-0">
        <div className="px-4 py-2 text-xs text-slate-500 border-b">
          {cargando ? 'Cargando…' : `${filtradas.length} de ${cuentas.length} fichas`}
          {bejActualizado && ` · Bejerman actualizado ${new Date(bejActualizado).toLocaleString('es-AR')}`}
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">ABC</th>
              <th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Localidad · Zona</th>
              <th className="px-3 py-2">Vendedor</th>
              <th className="px-3 py-2">Descuento sin usuario</th>
              <th className="px-3 py-2 text-right">Facturado 12 m</th>
              <th className="px-3 py-2 text-right">NP pendiente</th>
              <th className="px-3 py-2">Usuarios</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map(c => (
              <tr key={c.id} onClick={() => editar(c)}
                  className={`border-t cursor-pointer hover:bg-blue-50 ${c.activo ? '' : 'opacity-50'}`}>
                <td className="px-3 py-2"><BadgeCategoria salud={(c as any).salud} /></td>
                <td className="px-3 py-2">
                  <div className="font-medium">{c.nombre}</div>
                  {c.razon_social && c.razon_social !== c.nombre && <div className="text-xs text-slate-500">{c.razon_social}</div>}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{c.codigo_bejerman || '—'}</td>
                <td className="px-3 py-2 text-xs">{[c.localidad, c.zona].filter(Boolean).join(' · ') || '—'}</td>
                <td className="px-3 py-2 text-xs">{c.vendedor_nombre || <span className="text-amber-700">Sin vendedor</span>}</td>
                <td className="px-3 py-2 text-xs">{c.tipo_eventual ? `${nombreTipo(c)} ${Number(c.descuento_pct)}%` : '—'}</td>
                <td className="px-3 py-2 text-xs text-right">{c.bejerman ? pesos(c.bejerman.neto_12m) : '—'}</td>
                <td className="px-3 py-2 text-xs text-right">{c.bejerman?.np_pendiente ? pesos(c.bejerman.np_pendiente) : '—'}</td>
                <td className="px-3 py-2 text-xs">{c.usuarios.length || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold">{form.id ? 'Editar ficha' : 'Nueva ficha'}</h2>
              <div className="flex gap-2">
                {form.id && <a className="btn-ghost border" href={`/admin/cartera/${form.id}`}>Ver ficha y gestiones</a>}
                <button className="btn-ghost" onClick={() => setForm(null)}>Cerrar</button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {CAMPOS.map(([k, label]) => (
                <div key={k} className={k === 'nombre' || k === 'razon_social' || k === 'direccion' ? 'col-span-2' : ''}>
                  <label className="text-xs text-slate-500">{label}</label>
                  <input className="input" value={(form as any)[k] ?? ''}
                         onChange={e => setForm({ ...form, [k]: e.target.value })} />
                </div>
              ))}
              <div className="col-span-2">
                <label className="text-xs text-slate-500">Vendedor</label>
                <select className="input" value={form.vendedor_id} onChange={e => setForm({ ...form, vendedor_id: e.target.value })}>
                  <option value="">— Sin vendedor —</option>
                  {vendedores.filter(v => v.activo || v.id === form.vendedor_id).map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                </select>
              </div>
            </div>

            <div className="border rounded p-3 space-y-2">
              <div className="text-sm font-medium">Descuento para cotizar sin usuario</div>
              <p className="text-xs text-slate-500">
                Se propone al vendedor cuando cotiza a esta ficha y no tiene usuario en la lista (sin descuentos por cantidad).
              </p>
              <div className="flex gap-2">
                <select className="input" value={form.tipo_eventual}
                        onChange={e => { const t = TIPOS_EVENTUAL.find(x => x.id === e.target.value); setForm({ ...form, tipo_eventual: e.target.value, descuento_pct: t ? t.pcts[0] : '' }); }}>
                  <option value="">— Lo elige el vendedor —</option>
                  {TIPOS_EVENTUAL.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
                {tipoForm && (
                  <select className="input w-28" value={String(form.descuento_pct)} onChange={e => setForm({ ...form, descuento_pct: Number(e.target.value) })}>
                    {tipoForm.pcts.map(p => <option key={p} value={p}>{p}%</option>)}
                  </select>
                )}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-500">Categoría</label>
              <select className="input" value={form.categoria_manual} onChange={e => setForm({ ...form, categoria_manual: e.target.value })}>
                <option value="">Automática por lo facturado{(cuentaForm as any)?.salud ? ` (hoy ${(cuentaForm as any).salud.categoria_auto})` : ''}</option>
                <option value="A">A: contacto cada 15 días</option>
                <option value="B">B: contacto cada 30 días</option>
                <option value="C">C: contacto cada 60 días</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500">Observaciones</label>
              <textarea className="input" rows={3} value={form.observaciones}
                        onChange={e => setForm({ ...form, observaciones: e.target.value })} />
            </div>
            <label className="text-sm flex items-center gap-2">
              <input type="checkbox" checked={form.activo} onChange={e => setForm({ ...form, activo: e.target.checked })} /> Activo
            </label>

            {cuentaForm && (
              <div className="border rounded p-3 space-y-2">
                <div className="text-sm font-medium">Usuarios de la lista vinculados</div>
                {cuentaForm.usuarios.length === 0 && <p className="text-xs text-slate-500">Ninguno: se cotiza con el descuento de arriba.</p>}
                {cuentaForm.usuarios.map(u => (
                  <div key={u.id} className="flex justify-between items-center text-sm">
                    <span>{u.nombre || u.email} <span className="text-xs text-slate-500">{u.email}</span>{!u.activo && <span className="text-xs text-amber-700"> (inactivo)</span>}</span>
                    <button className="text-xs text-red-600 hover:underline" onClick={() => vincular(u.id, null)}>Quitar</button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <select className="input" value={usuarioAVincular} onChange={e => setUsuarioAVincular(e.target.value)}>
                    <option value="">— Vincular un usuario —</option>
                    {libres.map(u => <option key={u.id} value={u.id}>{u.nombre || u.email} ({u.email})</option>)}
                  </select>
                  <button className="btn-ghost border" disabled={!usuarioAVincular} onClick={() => vincular(usuarioAVincular, cuentaForm.id)}>Vincular</button>
                </div>
              </div>
            )}

            {cuentaForm && (
              <div className="border rounded p-3 space-y-2">
                <div className="text-sm font-medium">Bejerman</div>
                <BejermanFicha cuentaId={cuentaForm.id} />
              </div>
            )}

            {cuentaForm?.sgc_id && <p className="text-xs text-slate-400">ID en el SGC 360: {cuentaForm.sgc_id}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
              <button className="btn-primary" disabled={guardando || !form.nombre.trim()} onClick={guardar}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
