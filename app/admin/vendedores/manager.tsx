'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Vendedor = {
  id: string; nombre: string; email: string | null; telefono_whatsapp: string;
  activo: boolean; perfil_id: string | null; ve_todos_clientes: boolean;
  suplente_id?: string | null; suplente_desde?: string | null; suplente_hasta?: string | null;
  backoffice_id?: string | null;
};

const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const fmt = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '');

export default function VendedoresManager({ vendedoresIniciales, soloLectura = false, puedeSuplencia = false }: { vendedoresIniciales: Vendedor[]; soloLectura?: boolean; puedeSuplencia?: boolean }) {
  const supabase = createClient();
  const [vendedores, setVendedores] = useState<Vendedor[]>(vendedoresIniciales);
  const [form, setForm] = useState({ nombre: '', email: '', telefono: '', con_acceso: true, ve_todos_clientes: false });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [licDe, setLicDe] = useState<Vendedor | null>(null);
  const [lic, setLic] = useState({ suplente_id: '', desde: '', hasta: '' });

  async function guardarLicencia(quitar = false) {
    if (!licDe) return;
    setError(null); setOk(null);
    const res = await fetch('/api/vendedores/suplente', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendedor_id: licDe.id, suplente_id: quitar ? null : lic.suplente_id, desde: lic.desde || null, hasta: lic.hasta }),
    });
    const j = await res.json();
    if (!res.ok) { setError(j.error ?? 'Error'); return; }
    setOk(quitar ? `Se quitó la suplencia de ${licDe.nombre}.` : `Listo: durante la licencia de ${licDe.nombre} lo cubre quien elegiste.`);
    setLicDe(null); await cargar();
  }
  function abrirLicencia(v: Vendedor) {
    setLicDe(v);
    setLic({ suplente_id: v.suplente_id ?? '', desde: v.suplente_desde ?? '', hasta: v.suplente_hasta ?? '' });
  }
  const nombreDe = (id?: string | null) => vendedores.find(x => x.id === id)?.nombre ?? '—';
  const vigente = (v: Vendedor) => !!v.suplente_id && !!v.suplente_hasta && v.suplente_hasta >= hoyAR() && (!v.suplente_desde || v.suplente_desde <= hoyAR());
  const programada = (v: Vendedor) => !!v.suplente_id && !!v.suplente_hasta && v.suplente_hasta >= hoyAR() && !vigente(v);

  async function cargar() {
    const { data } = await supabase.from('vendedores').select('*')
      .is('distribuidor_id', null).order('nombre');
    setVendedores((data as Vendedor[]) ?? []);
  }

  async function llamar(body: any) {
    setError(null); setOk(null);
    const res = await fetch('/api/equipo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? 'Error'); return null; }
    return json;
  }

  function mensajeAcceso(j: any, base: string) {
    if (j.mailEnviado) return `${base} Le enviamos un mail para que elija su contraseña.`;
    if (j.linkAcceso) return `${base} No se pudo enviar el mail. Pasale este link: ${j.linkAcceso}`;
    return base;
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const j = await llamar({ accion: 'crear', ...form });
    setEnviando(false);
    if (!j) return;
    setForm({ nombre: '', email: '', telefono: '', con_acceso: true, ve_todos_clientes: false });
    setOk(mensajeAcceso(j, 'Vendedor agregado.'));
    await cargar();
  }

  async function darAcceso(v: Vendedor) {
    const j = await llamar({ accion: 'dar_acceso', vendedor_id: v.id });
    if (j) { setOk(mensajeAcceso(j, `Usuario creado para ${v.nombre}.`)); await cargar(); }
  }

  async function cambiarAlcance(v: Vendedor, todos: boolean) {
    const j = await llamar({ accion: 'permisos', vendedor_id: v.id, ve_todos_clientes: todos });
    if (j) await cargar();
  }

  async function cambiarBackoffice(v: Vendedor, perfilId: string) {
    const j = await llamar({ accion: 'backoffice', vendedor_id: v.id, backoffice_perfil_id: perfilId || null });
    if (j) await cargar();
  }
  // Candidatos a backoffice: vendedores de Hydrom con usuario que ven todos los clientes
  const candidatosBackoffice = vendedores.filter(x => x.perfil_id && x.ve_todos_clientes && x.activo);

  async function cargarEmail(v: Vendedor) {
    const email = prompt(`Email de ${v.nombre}:`);
    if (!email) return;
    const j = await llamar({ accion: 'email', vendedor_id: v.id, email });
    if (j) await cargar();
  }

  async function toggleActivo(v: Vendedor) {
    const j = await llamar({ accion: 'activo', vendedor_id: v.id, activo: !v.activo });
    if (j) await cargar();
  }

  async function borrar(v: Vendedor) {
    const msg = v.perfil_id
      ? `¿Dar de baja a ${v.nombre}? Ya no va a poder ingresar al sistema.`
      : `¿Borrar a ${v.nombre}?`;
    if (!confirm(msg)) return;
    const j = await llamar({ accion: 'borrar', vendedor_id: v.id });
    if (j) { if (j.desactivado) setOk(`${v.nombre} fue dado de baja.`); await cargar(); }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <p className="text-sm text-slate-500">
        Vendedores de Hydrom. Cuando un cliente tiene un vendedor asignado, sus pedidos se envían por WhatsApp a su celular.
        Si le das usuario, cada vendedor ingresa con su propio email y contraseña y ve solo a los clientes que le asignes
        (o a todos los clientes directos, según el interruptor).
      </p>

      {soloLectura && <p className="text-sm text-slate-500">Solo lectura: los vendedores los gestiona un admin.</p>}
      {!soloLectura && <form onSubmit={crear} className="card space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-sm font-medium">Nombre</label>
            <input className="input" required value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} />
          </div>
          <div>
            <label className="text-sm font-medium">Email {form.con_acceso && '(obligatorio con usuario)'}</label>
            <input className="input" type="email" required={form.con_acceso} value={form.email}
                   onChange={e => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="text-sm font-medium">Celular (WhatsApp)</label>
            <input className="input" required placeholder="5493511234567" value={form.telefono}
                   onChange={e => setForm({ ...form, telefono: e.target.value })} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.con_acceso} onChange={e => setForm({ ...form, con_acceso: e.target.checked })} />
            Darle usuario de acceso
          </label>
          {form.con_acceso && (
            <label className="flex items-center gap-2">
              Puede ver:
              <select className="input py-1 text-sm w-auto" value={form.ve_todos_clientes ? 'todos' : 'asignados'}
                      onChange={e => setForm({ ...form, ve_todos_clientes: e.target.value === 'todos' })}>
                <option value="asignados">Solo sus clientes asignados</option>
                <option value="todos">Todos los clientes directos</option>
              </select>
            </label>
          )}
          <button className="btn-primary ml-auto" disabled={enviando}>{enviando ? 'Guardando...' : 'Agregar vendedor'}</button>
        </div>
      </form>}

      {error && <p className="text-sm text-red-600 break-all">{error}</p>}
      {ok && <p className="text-sm text-green-700 break-all">{ok}</p>}

      {licDe && (
        <div className="card space-y-3 border-amber-300">
          <h3 className="font-semibold">Licencia de {licDe.nombre}</h3>
          <p className="text-xs text-slate-500">
            Mientras dure, los avisos de pedidos de sus clientes por WhatsApp van al suplente y el suplente puede ver y gestionar esos clientes.
            Al pasar la fecha "hasta" vuelve todo a {licDe.nombre} automáticamente.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-sm font-medium">Suplente</label>
              <select className="input" value={lic.suplente_id} onChange={e => setLic({ ...lic, suplente_id: e.target.value })}>
                <option value="">— elegir —</option>
                {vendedores.filter(x => x.id !== licDe.id && x.activo).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Desde (opcional)</label>
              <input type="date" className="input" value={lic.desde} onChange={e => setLic({ ...lic, desde: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium">Hasta (inclusive)</label>
              <input type="date" className="input" value={lic.hasta} onChange={e => setLic({ ...lic, hasta: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-3 items-center">
            <button onClick={() => guardarLicencia()} disabled={!lic.suplente_id || !lic.hasta} className="btn-primary">Guardar</button>
            {licDe.suplente_id && <button onClick={() => guardarLicencia(true)} className="text-sm text-red-600 underline">Quitar suplencia</button>}
            <button onClick={() => setLicDe(null)} className="text-sm text-slate-500 underline">Cancelar</button>
          </div>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th className="py-2">Nombre</th><th>Email</th><th>Celular</th><th>Usuario</th><th>Ve</th><th>Backoffice</th><th>Activo</th>{puedeSuplencia && <th>Licencia</th>}<th></th></tr>
          </thead>
          <tbody>
            {vendedores.map(v => (
              <tr key={v.id} className="border-t border-slate-100">
                <td className="py-2">{v.nombre}</td>
                <td>{v.email || '—'}</td>
                <td className="font-mono text-xs">{v.telefono_whatsapp}</td>
                <td>
                  {v.perfil_id
                    ? <span className="text-green-600">Sí</span>
                    : soloLectura ? <span className="text-slate-400">No</span>
                    : v.email
                      ? <button onClick={() => darAcceso(v)} className="text-xs text-brand underline">Dar acceso</button>
                      : <button onClick={() => cargarEmail(v)} className="text-xs text-slate-500 underline">Cargar email</button>}
                </td>
                <td>
 {v.perfil_id && soloLectura ? (v.ve_todos_clientes ? 'Todos' : 'Sus clientes') : v.perfil_id ? (
                    <select className="input py-1 text-xs w-auto" value={v.ve_todos_clientes ? 'todos' : 'asignados'}
                            onChange={e => cambiarAlcance(v, e.target.value === 'todos')}>
                      <option value="asignados">Sus clientes</option>
                      <option value="todos">Todos</option>
                    </select>
                  ) : '—'}
                </td>
                <td className="text-xs">
                  {!v.perfil_id ? '—' : soloLectura
                    ? (candidatosBackoffice.find(x => x.perfil_id === v.backoffice_id)?.nombre ?? '—')
                    : (
                      <select className="input py-1 text-xs w-auto" value={v.backoffice_id ?? ''}
                              onChange={e => cambiarBackoffice(v, e.target.value)}>
                        <option value="">Sin asignar</option>
                        {candidatosBackoffice.filter(x => x.id !== v.id).map(x => <option key={x.id} value={x.perfil_id!}>{x.nombre}</option>)}
                      </select>
                    )}
                </td>
                <td>
                  {soloLectura
                    ? <span className={v.activo ? 'text-green-600' : 'text-red-500'}>{v.activo ? 'Sí' : 'No'}</span>
                    : <button onClick={() => toggleActivo(v)} className={v.activo ? 'text-green-600 underline' : 'text-red-500 underline'}>
                        {v.activo ? 'Sí' : 'No'}
                      </button>}
                </td>
                {puedeSuplencia && (
                  <td className="text-xs">
                    {(vigente(v) || programada(v)) && (
                      <div className={vigente(v) ? 'text-amber-700' : 'text-slate-500'}>
                        {vigente(v) ? 'De licencia' : 'Programada'}: lo cubre {nombreDe(v.suplente_id)}
                        {' '}({v.suplente_desde ? `${fmt(v.suplente_desde)} al ` : 'hasta el '}{fmt(v.suplente_hasta)})
                      </div>
                    )}
                    <button onClick={() => abrirLicencia(v)} className="text-brand underline">
                      {v.suplente_id && v.suplente_hasta && v.suplente_hasta >= hoyAR() ? 'Cambiar' : 'Designar suplente'}
                    </button>
                  </td>
                )}
                <td className="text-right">
                  {!soloLectura && <button onClick={() => borrar(v)} className="text-xs text-red-600 underline">{v.perfil_id ? 'Dar de baja' : 'Borrar'}</button>}
                </td>
              </tr>
            ))}
            {vendedores.length === 0 && (
              <tr><td colSpan={9} className="py-6 text-center text-slate-400">Todavía no cargaste vendedores.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
