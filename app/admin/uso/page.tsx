import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
const DIAS = 30;

function fecha(d?: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
}

export default async function UsoPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/login');
  const admin = createAdminClient();
  const desde = new Date(Date.now() - DIAS * 86400000).toISOString();

  const [logsR, pedR, profR, usersR] = await Promise.all([
    admin.from('busquedas_log').select('usuario_id, termino, origen, resultados, created_at').gte('created_at', desde).order('created_at', { ascending: false }).limit(5000),
    admin.from('pedidos').select('id, cliente_id, created_at').gte('created_at', desde).limit(5000),
    admin.from('profiles').select('id, nombre, rol').in('rol', ['cliente', 'distribuidor', 'vendedor']),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const sinTabla = !!logsR.error;
  const logs = logsR.data ?? [];
  const pedidos = pedR.data ?? [];
  const ingreso = new Map((usersR.data?.users ?? []).map(u => [u.id, { email: u.email ?? '', last: u.last_sign_in_at ?? null }]));

  // Búsquedas agrupadas por término
  const norm = (t: string) => t.trim().toLowerCase();
  const grupos = new Map<string, { termino: string; veces: number; sinRes: number; origenes: Set<string>; ultima: string; usuarios: Set<string> }>();
  for (const l of logs) {
    const k = norm(l.termino);
    const g = grupos.get(k) ?? { termino: l.termino, veces: 0, sinRes: 0, origenes: new Set(), ultima: l.created_at, usuarios: new Set() };
    g.veces++; if (l.resultados === 0) g.sinRes++; g.origenes.add(l.origen); if (l.usuario_id) g.usuarios.add(l.usuario_id);
    if (l.created_at > g.ultima) g.ultima = l.created_at;
    grupos.set(k, g);
  }
  const lista = Array.from(grupos.values());
  const sinResultado = lista.filter(g => g.sinRes > 0).sort((a, b) => b.sinRes - a.sinRes || b.ultima.localeCompare(a.ultima)).slice(0, 40);
  const frecuentes = lista.sort((a, b) => b.veces - a.veces).slice(0, 20);

  // Actividad por usuario
  const busq = new Map<string, number>(); for (const l of logs) if (l.usuario_id) busq.set(l.usuario_id, (busq.get(l.usuario_id) ?? 0) + 1);
  const ped = new Map<string, number>(); for (const p of pedidos) ped.set(p.cliente_id, (ped.get(p.cliente_id) ?? 0) + 1);
  const usuarios = (profR.data ?? []).map(p => ({
    id: p.id, nombre: p.nombre || ingreso.get(p.id)?.email || p.id, email: ingreso.get(p.id)?.email ?? '', rol: p.rol,
    ultimo: ingreso.get(p.id)?.last ?? null, busquedas: busq.get(p.id) ?? 0, pedidos: ped.get(p.id) ?? 0,
  })).sort((a, b) => (b.ultimo ?? '').localeCompare(a.ultimo ?? ''));
  const hace7 = Date.now() - 7 * 86400000;
  const activos7 = usuarios.filter(u => u.ultimo && new Date(u.ultimo).getTime() >= hace7).length;
  const nunca = usuarios.filter(u => !u.ultimo).length;

  const Card = ({ t, v, s }: { t: string; v: number | string; s?: string }) => (
    <div className="card"><div className="text-xs uppercase text-slate-500">{t}</div><div className="text-3xl font-bold">{v}</div>{s && <div className="text-xs text-slate-400">{s}</div>}</div>
  );

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Uso de la plataforma</h1>
        <p className="text-sm text-slate-500">Últimos {DIAS} días. Sirve para ver si la beta se está usando y qué busca la gente y no encuentra.</p>
      </div>

      {sinTabla && <div className="card text-sm text-amber-700">Falta correr la migración 044 en Supabase (registro de búsquedas). Hasta entonces solo se ven ingresos y pedidos.</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card t="Usuarios activos (7 días)" v={activos7} s={`de ${usuarios.length}${nunca ? ` · ${nunca} nunca ingresaron` : ''}`} />
        <Card t="Búsquedas" v={logs.length} />
        <Card t="Sin resultado" v={logs.filter(l => l.resultados === 0).length} s="búsquedas" />
        <Card t="Pedidos" v={pedidos.length} />
      </div>

      <div className="card">
        <h2 className="font-semibold mb-1">🔍 Búsquedas sin resultado</h2>
        <p className="text-xs text-slate-500 mb-3">Lo que se buscó y no se encontró: modelos que faltan en la guía de aplicaciones o productos que piden y no están.</p>
        {sinResultado.length === 0 ? <p className="text-sm text-slate-400">Ninguna por ahora.</p> : (
          <table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-1">Búsqueda</th><th>Veces</th><th>Dónde</th><th>Última</th></tr></thead>
            <tbody>{sinResultado.map(g => (
              <tr key={g.termino} className="border-b border-slate-100"><td className="py-1 font-medium">{g.termino}</td><td>{g.sinRes}</td>
                <td className="text-xs text-slate-500">{Array.from(g.origenes).map(o => o === 'aplicaciones' ? 'Aplicaciones' : 'Lista').join(', ')}</td><td className="text-xs text-slate-500">{fecha(g.ultima)}</td></tr>))}</tbody></table>
        )}
      </div>

      <div className="card">
        <h2 className="font-semibold mb-3">🔥 Lo más buscado</h2>
        {frecuentes.length === 0 ? <p className="text-sm text-slate-400">Sin datos todavía.</p> : (
          <div className="flex flex-wrap gap-2">{frecuentes.map(g => (
            <span key={g.termino} className="px-3 py-1 rounded-full bg-slate-100 text-sm">{g.termino} <b className="text-slate-500">×{g.veces}</b></span>))}</div>
        )}
      </div>

      <div className="card">
        <h2 className="font-semibold mb-3">👥 Actividad por usuario</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-1">Usuario</th><th>Rol</th><th>Último ingreso</th><th className="text-right">Búsquedas</th><th className="text-right">Pedidos</th></tr></thead>
            <tbody>{usuarios.map(u => (
              <tr key={u.id} className="border-b border-slate-100">
                <td className="py-1"><div className="font-medium">{u.nombre}</div>{u.email && u.email !== u.nombre && <div className="text-xs text-slate-400">{u.email}</div>}</td>
                <td className="text-xs text-slate-500">{u.rol}</td>
                <td className={u.ultimo ? 'text-xs' : 'text-xs text-amber-600'}>{u.ultimo ? fecha(u.ultimo) : 'Nunca ingresó'}</td>
                <td className="text-right">{u.busquedas}</td><td className="text-right">{u.pedidos}</td></tr>))}</tbody></table>
        </div>
      </div>
    </div>
  );
}
