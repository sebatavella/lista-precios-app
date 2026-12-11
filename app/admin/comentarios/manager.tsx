'use client';
import { useState } from 'react';

type Comentario = any;
const ESTADOS: [string, string][] = [['nuevo', 'Nuevo'], ['en_curso', 'En curso'], ['resuelto', 'Resuelto'], ['descartado', 'Descartado']];
const TIPO_LABEL: Record<string, string> = { bug: '🐞 Error', mejora: '💡 Mejora', otro: '💬 Otro' };
const ESTADO_COLOR: Record<string, string> = {
  nuevo: 'bg-red-100 text-red-700', en_curso: 'bg-amber-100 text-amber-800',
  resuelto: 'bg-green-100 text-green-700', descartado: 'bg-slate-100 text-slate-500',
};

export default function ComentariosManager({ inicial }: { inicial: Comentario[] }) {
  const [items, setItems] = useState<Comentario[]>(inicial);
  const [filtroEstado, setFiltroEstado] = useState('abiertos');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const visibles = items.filter(c =>
    (filtroEstado === 'todos' ? true : filtroEstado === 'abiertos' ? ['nuevo', 'en_curso'].includes(c.estado) : c.estado === filtroEstado) &&
    (!filtroTipo || c.tipo === filtroTipo)
  );
  const cuenta = (e: string) => items.filter(c => e === 'abiertos' ? ['nuevo', 'en_curso'].includes(c.estado) : e === 'todos' ? true : c.estado === e).length;

  async function guardar(id: string, cambios: { estado?: string; nota_admin?: string }) {
    setError(null);
    const res = await fetch('/api/comentarios', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...cambios }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setError(json.error ?? 'No se pudo guardar');
    setItems(prev => prev.map(c => c.id === id ? { ...c, ...cambios } : c));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-sm items-center">
        {[['abiertos', 'Abiertos'], ...ESTADOS, ['todos', 'Todos']].map(([v, label]) => (
          <button key={v} type="button" onClick={() => setFiltroEstado(v)}
            className={`px-3 py-1.5 rounded-md ${filtroEstado === v ? 'bg-brand text-white' : 'bg-white border border-slate-200 hover:bg-slate-50'}`}>
            {label} ({cuenta(v)})
          </button>
        ))}
        <select className="input !w-auto text-sm ml-auto" value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          <option value="bug">Errores</option>
          <option value="mejora">Mejoras</option>
          <option value="otro">Otros</option>
        </select>
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}

      {visibles.length === 0 && <div className="card text-center text-slate-400 py-8">No hay comentarios para mostrar.</div>}

      {visibles.map(c => (
        <div key={c.id} className="card space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{TIPO_LABEL[c.tipo] ?? c.tipo}</span>
            <span className={`px-2 py-0.5 rounded-full font-medium ${ESTADO_COLOR[c.estado]}`}>{ESTADOS.find(([v]) => v === c.estado)?.[1]}</span>
            <span>{new Date(c.created_at).toLocaleString('es-AR')}</span>
            <span>·</span>
            <span>{c.usuario_nombre || c.usuario_email || 'Usuario'} {c.rol ? `(${c.rol})` : ''}</span>
            {c.pagina && <span className="font-mono">· {c.pagina}</span>}
          </div>
          <p className="whitespace-pre-wrap text-sm">{c.mensaje}</p>
          {c.navegador && <p className="text-[10px] text-slate-400 truncate" title={c.navegador}>{c.navegador}</p>}

          <div className="flex flex-wrap gap-2 items-start pt-1">
            <select className="input !w-auto text-sm" value={c.estado} onChange={e => guardar(c.id, { estado: e.target.value })}>
              {ESTADOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <textarea
              className="input flex-1 min-w-[220px] text-sm" rows={1}
              placeholder="Nota interna (qué se hizo, por qué se descarta…)"
              defaultValue={c.nota_admin ?? ''}
              onBlur={e => { if ((e.target.value || '') !== (c.nota_admin ?? '')) guardar(c.id, { nota_admin: e.target.value }); }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
