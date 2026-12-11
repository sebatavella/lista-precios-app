'use client';
import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';

type Vendedor = { id: string; nombre: string };
type Cliente = any;

// --- COMPONENTE PARA ASIGNAR GRUPOS DE DESCUENTO POR CANTIDAD ---
// Se activa o desactiva el grupo completo (todos sus escalones juntos).
function AsignarReglas({ clienteId }: { clienteId: string }) {
  const supabase = createClient();
  const [grupos, setGrupos] = useState<{ id: string; nombre: string; activo: boolean }[]>([]);
  const [reglas, setReglas] = useState<{ id: string; grupo_id: string | null }[]>([]);
  const [asignadas, setAsignadas] = useState<string[]>([]);

  useEffect(() => {
    supabase.from('grupos_descuento').select('id, nombre, activo').order('nombre').then(({ data }) => setGrupos(data ?? []));
    supabase.from('reglas_descuento').select('id, grupo_id').not('grupo_id', 'is', null).then(({ data }) => setReglas(data ?? []));
    supabase.from('cliente_reglas').select('regla_id').eq('cliente_id', clienteId).then(({ data }) => {
      setAsignadas(data?.map(d => d.regla_id) ?? []);
    });
  }, [clienteId, supabase]);

  const idsDe = (gid: string) => reglas.filter(r => r.grupo_id === gid).map(r => r.id);
  const activoEn = (gid: string) => { const ids = idsDe(gid); return ids.length > 0 && ids.every(id => asignadas.includes(id)); };

  async function toggle(gid: string) {
    const ids = idsDe(gid);
    if (activoEn(gid)) {
      await supabase.from('cliente_reglas').delete().eq('cliente_id', clienteId).in('regla_id', ids);
      setAsignadas(asignadas.filter(id => !ids.includes(id)));
    } else {
      const faltan = ids.filter(id => !asignadas.includes(id));
      if (faltan.length) await supabase.from('cliente_reglas').insert(faltan.map(regla_id => ({ cliente_id: clienteId, regla_id })));
      setAsignadas([...asignadas, ...faltan]);
    }
  }

  if (grupos.length === 0) return <span className="text-xs text-slate-400">No hay grupos de descuento</span>;

  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {grupos.map(g => (
        <button
          key={g.id}
          onClick={() => toggle(g.id)}
          type="button"
          className={`text-[10px] px-2 py-1 rounded border transition-colors ${
            activoEn(g.id)
              ? 'bg-green-100 border-green-300 text-green-800 font-medium'
              : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
          }`}
        >
          {g.nombre}
        </button>
      ))}
    </div>
  );
}

// --- DESCUENTO BASE: hasta 3 descuentos acumulativos (ej. 35% + 12% + 0%) ---
function DescuentosBase({ cliente, editable, onGuardar }: { cliente: any; editable: boolean; onGuardar: (c: any) => void }) {
  const [d, setD] = useState([
    Number(cliente.descuento_pct ?? 0), Number(cliente.descuento2_pct ?? 0), Number(cliente.descuento3_pct ?? 0),
  ]);
  useEffect(() => {
    setD([Number(cliente.descuento_pct ?? 0), Number(cliente.descuento2_pct ?? 0), Number(cliente.descuento3_pct ?? 0)]);
  }, [cliente.descuento_pct, cliente.descuento2_pct, cliente.descuento3_pct]);
  const total = 100 * (1 - d.reduce((acc, x) => acc * (1 - x / 100), 1));
  const guardar = () => onGuardar({ descuento_pct: d[0], descuento2_pct: d[1], descuento3_pct: d[2] });
  return (
    <div className="min-w-[150px]">
      <div className="flex items-center gap-1">
        {d.map((x, i) => (
          <div key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-slate-400 text-xs">+</span>}
            <input type="number" min="0" max="100" step="0.01" className="input !px-1 !w-14 text-center text-sm"
              disabled={!editable} title={editable ? '' : 'Lo define un admin'} value={x}
              onChange={e => setD(d.map((v, k) => k === i ? Number(e.target.value) : v))}
              onBlur={guardar} />
          </div>
        ))}
      </div>
      <div className="text-[11px] text-slate-500 mt-1">Total acumulado: <b>{total.toFixed(2).replace(/\.?0+$/, '')}%</b></div>
    </div>
  );
}

// --- REASIGNAR CLIENTES EN BLOQUE (de un vendedor a otro) ---
// Solo clientes directos de Hydrom (los de distribuidores se gestionan desde su distribuidor).
function ReasignarEnBloque({ clientes, vendedores, onListo }: { clientes: Cliente[]; vendedores: Vendedor[]; onListo: () => void }) {
  const [desde, setDesde] = useState('');
  const [hacia, setHacia] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const directos = clientes.filter((c: any) => !c.distribuidor_id);
  const afectados = desde ? directos.filter((c: any) => desde === 'ninguno' ? !c.vendedor_id : c.vendedor_id === desde) : [];
  const nombreDe = (id: string) => id === 'ninguno' ? 'sin vendedor' : vendedores.find(v => v.id === id)?.nombre ?? '';
  const destinoTxt = hacia === 'ninguno' ? 'sin vendedor' : nombreDe(hacia);
  const listo = !!desde && !!hacia && desde !== hacia && afectados.length > 0;

  async function reasignar() {
    if (!listo) return;
    if (!confirm(`Vas a pasar ${afectados.length} cliente${afectados.length === 1 ? '' : 's'} de ${nombreDe(desde)} a ${destinoTxt}. ¿Confirmás?`)) return;
    setTrabajando(true); setMsg(null);
    const res = await fetch('/api/clientes/reasignar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ desde, hacia: hacia === 'ninguno' ? null : hacia })
    });
    const json = await res.json().catch(() => ({}));
    setTrabajando(false);
    if (!res.ok) return setMsg({ tipo: 'error', texto: json.error ?? 'No se pudo reasignar' });
    setMsg({ tipo: 'ok', texto: `Listo: ${json.actualizados} cliente${json.actualizados === 1 ? '' : 's'} pasaron a ${destinoTxt}.` });
    setDesde(''); setHacia('');
    onListo();
  }

  return (
    <div className="card mt-4">
      <h2 className="font-semibold mb-1">Reasignar clientes en bloque</h2>
      <p className="text-xs text-slate-500 mb-3">Pasa todos los clientes directos de un vendedor a otro (por ejemplo, por una licencia o una baja).</p>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs font-medium text-slate-500">De</label>
          <select className="input" value={desde} onChange={e => setDesde(e.target.value)}>
            <option value="">— Elegí —</option>
            <option value="ninguno">Sin vendedor</option>
            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">A</label>
          <select className="input" value={hacia} onChange={e => setHacia(e.target.value)}>
            <option value="">— Elegí —</option>
            <option value="ninguno">Sin vendedor</option>
            {vendedores.filter(v => v.id !== desde).map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
        </div>
        <button type="button" className="btn-primary" disabled={!listo || trabajando} onClick={reasignar}>
          {trabajando ? 'Reasignando…' : listo ? `Reasignar ${afectados.length} cliente${afectados.length === 1 ? '' : 's'}` : 'Reasignar'}
        </button>
      </div>
      {desde && afectados.length === 0 && <p className="text-xs text-slate-500 mt-2">Ese vendedor no tiene clientes directos asignados.</p>}
      {msg && <p className={`text-sm mt-2 ${msg.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{msg.texto}</p>}
    </div>
  );
}

export default function ClientesManager({
  clientesIniciales, vendedores, distribuidores, esAdmin
}: { clientesIniciales: Cliente[]; vendedores: Vendedor[]; distribuidores: { id: string, nombre: string }[]; esAdmin: boolean }) {
  const supabase = createClient();
  const router = useRouter();
  const [clientes, setClientes] = useState(clientesIniciales);
  useEffect(() => { setClientes(clientesIniciales); }, [clientesIniciales]);
  const [form, setForm] = useState({
    email: '', nombre: '', descuento_pct: 0, vendedor_id: '', distribuidor_id: '', rol: 'cliente'
  });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  async function refrescar() {
    // La lista se vuelve a pedir al servidor
    router.refresh();
  }

  async function invitar(e: React.FormEvent) {
    e.preventDefault(); setError(null); setOk(null);
    setCreando(true);
    const res = await fetch('/api/clientes/invitar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    });
    setCreando(false);
    const json = await res.json();
    
    if (!res.ok) return setError(json.error ?? 'Error al invitar');
    
    if (json.mailEnviado) {
      setOk('Cliente creado. Le enviamos un mail con el link para elegir su contraseña.');
    } else if (json.linkAcceso) {
      setOk(`Cliente creado, pero no se pudo enviar el mail. Pasale este link para que elija su contraseña: ${json.linkAcceso}`);
    } else {
      setError('Cliente creado, pero no se pudo generar el link de acceso. Usá "Reenviar acceso" en la tabla.');
    }
    
    setForm({ email: '', nombre: '', descuento_pct: 0, vendedor_id: '', distribuidor_id: '', rol: 'cliente' });
    await refrescar();
  }

  async function cambiarRol(id: string, rol: string) {
    setError(null);
    const res = await fetch('/api/clientes/rol', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, rol })
    });
    const json = await res.json();
    if (!res.ok) setError(json.error ?? 'Error al cambiar el rol');
    await refrescar();
  }

  async function reenviarAcceso(id: string) {
    setError(null); setOk(null);
    const res = await fetch('/api/clientes/reenviar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error ?? 'Error al reenviar el acceso');
    if (json.mailEnviado) setOk('Se reenvió el mail con el link para elegir contraseña.');
    else if (json.linkAcceso) setOk(`No se pudo enviar el mail. Pasale este link: ${json.linkAcceso}`);
    else setError('No se pudo generar el link.');
  }

  async function cambiarActivo(id: string, activo: boolean) {
    setError(null); setOk(null);
    const res = await fetch('/api/clientes/activar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, activo })
    });
    const json = await res.json();
    if (!res.ok) setError(json.error ?? 'Error al cambiar el estado');
    else if (json.mailEnviado === true) setOk('Usuario habilitado. Se le envió un mail de aviso.');
    else if (json.mailEnviado === false) setError('Usuario habilitado, pero no se pudo enviar el mail de aviso.');
    await refrescar();
  }

  async function actualizarCliente(id: string, campos: any) {
    const { error } = await supabase.from('clientes').update(campos).eq('id', id);
    if (error) return setError(error.message);
    await refrescar();
  }

  // Pendientes de aprobación primero; el resto conserva el orden original
  const ordenados = [...clientes].sort(
    (a, b) => Number(a.activo !== false) - Number(b.activo !== false)
  );
  const pendientes = clientes.filter(c => c.activo === false).length;

  return (
    <>
      <form onSubmit={invitar} className="card grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="text-xs font-medium text-slate-500">Email</label>
          <input className="input" type="email" placeholder="cliente@mail.com"
            value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Nombre</label>
          <input className="input" placeholder="Nombre" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} required />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Rol</label>
          <select className="input" value={form.rol} onChange={e => setForm({ ...form, rol: e.target.value })}>
            <option value="cliente">Cliente</option>
            {esAdmin && <option value="distribuidor">Distribuidor</option>}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">% Descuento</label>
          <input className="input" type="number" placeholder="0" disabled={!esAdmin} title={esAdmin ? '' : 'Lo define un admin'} value={form.descuento_pct} onChange={e => setForm({ ...form, descuento_pct: Number(e.target.value) })} />
        </div>
        <div>
          <button className="btn-primary w-full" disabled={creando}>
            {creando ? '...' : 'Invitar'}
          </button>
        </div>
        
        <div className="lg:col-span-3">
          <label className="text-xs font-medium text-slate-500">Vendedor (opcional)</label>
          <select className="input" value={form.vendedor_id} onChange={e => setForm({ ...form, vendedor_id: e.target.value })}>
            <option value="">— Sin vendedor —</option>
            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
        </div>
        <div className="lg:col-span-3">
          <label className="text-xs font-medium text-slate-500">Distribuidor (si aplica)</label>
          <select className="input" value={form.distribuidor_id} onChange={e => setForm({ ...form, distribuidor_id: e.target.value })}>
            <option value="">— Ninguno (Hydrom directo) —</option>
            {distribuidores.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>
      </form>

      {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
      {ok && <p className="text-green-700 text-sm mt-2 bg-green-50 p-2 rounded break-all">{ok}</p>}
      {pendientes > 0 && (
        <p className="text-amber-800 text-sm mt-2 bg-amber-50 border border-amber-200 p-2 rounded">
          Hay {pendientes} {pendientes === 1 ? 'usuario pendiente' : 'usuarios pendientes'} de aprobación.
          Revisá sus datos y tildá "Activo" para habilitarlos.
        </p>
      )}

      <ReasignarEnBloque clientes={clientes} vendedores={vendedores} onListo={refrescar} />

      <div className="card overflow-x-auto mt-4">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th>Email</th>
              <th>Nombre / Rol</th>
              <th>% Dto Base</th>
              <th>Reglas</th>
              <th>Vendedor</th>
              <th>Distribuidor</th>
              <th>Activo</th>
            </tr>
          </thead>
          <tbody>
            {ordenados.map(c => (
              <tr key={c.id} className={`border-t border-slate-100 ${c.activo === false ? 'bg-amber-50' : ''}`}>
                <td className="py-3 font-mono text-xs">
                  {c.email}
                  <button type="button"
                    className="block font-sans text-[10px] text-blue-700 hover:underline mt-1"
                    onClick={() => reenviarAcceso(c.id)}>
                    Reenviar acceso
                  </button>
                </td>
                <td>
                  <div className="font-medium">{c.profiles?.nombre ?? '—'}</div>
                  {!esAdmin ? <div className="text-[11px] text-slate-500 capitalize">{c.profiles?.rol ?? 'cliente'}</div> : <select
                    className="input text-[11px] py-1 mt-1"
                    value={c.profiles?.rol ?? 'cliente'}
                    onChange={e => cambiarRol(c.id, e.target.value)}
                  >
                    <option value="cliente">Cliente</option>
                    <option value="distribuidor">Distribuidor</option>
                    <option value="ingenieria">Ingeniería de producto</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="admin">Admin</option>
                  </select>}
                  {c.activo === false && <div className="text-[10px] font-bold text-amber-700">PENDIENTE DE APROBACIÓN</div>}
                </td>
                
                <td>
                  <DescuentosBase cliente={c} editable={esAdmin} onGuardar={(campos) => actualizarCliente(c.id, campos)} />
                </td>
                <td className="py-2">
                  {esAdmin ? <AsignarReglas clienteId={c.id} /> : <span className="text-xs text-slate-400">Solo admin</span>}
                </td>
                
                <td>
                  <select 
                    className="input" 
                    defaultValue={c.vendedor_id ?? ''}
                    onChange={(e) => actualizarCliente(c.id, { vendedor_id: e.target.value || null })}
                  >
                    <option value="">—</option>
                    {vendedores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                  </select>
                </td>
                <td>
                  <select 
                    className="input" 
                    defaultValue={c.distribuidor_id ?? ''}
                    onChange={(e) => actualizarCliente(c.id, { distribuidor_id: e.target.value || null })}
                  >
                    <option value="">—</option>
                    {distribuidores.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                  </select>
                </td>
                <td>
                  <input key={`${c.id}-${c.activo}`} type="checkbox" defaultChecked={c.activo}
                    onChange={e => cambiarActivo(c.id, e.target.checked)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}