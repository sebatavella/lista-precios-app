'use client';
import { useState } from 'react';

export default function NovedadesManager({ iniciales, whatsappInicial }: { iniciales: any[]; whatsappInicial: string }) {
  const [lista, setLista] = useState(iniciales);
  const [form, setForm] = useState({ tipo: 'novedad', titulo: '', texto: '' });
  const [wa, setWa] = useState(whatsappInicial);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function llamar(body: any) {
    setError(null); setMsg(null);
    const res = await fetch('/api/novedades', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? 'Error'); return null; }
    return json;
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const j = await llamar({ accion: 'crear', ...form });
    if (j) { setLista([j.novedad, ...lista]); setForm({ ...form, titulo: '', texto: '' }); setMsg('Publicada'); }
  }
  async function toggle(n: any) {
    const j = await llamar({ accion: 'activo', id: n.id, activo: !n.activo });
    if (j) setLista(lista.map(x => x.id === n.id ? { ...x, activo: !n.activo } : x));
  }
  async function borrar(n: any) {
    if (!confirm('¿Borrar esta publicación?')) return;
    const j = await llamar({ accion: 'borrar', id: n.id });
    if (j) setLista(lista.filter(x => x.id !== n.id));
  }
  async function guardarWa() {
    const j = await llamar({ accion: 'whatsapp', numero: wa });
    if (j) setMsg('WhatsApp guardado');
  }

  return (
    <>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {msg && <p className="text-sm text-green-700">{msg}</p>}

      <div className="card space-y-2">
        <h2 className="font-semibold">WhatsApp de contacto</h2>
        <p className="text-xs text-slate-500">Botón "Contactar por WhatsApp" del inicio. Con código de país, sin + ni espacios (ej: 5493511234567). Si el cliente tiene vendedor con WhatsApp, se usa el de su vendedor.</p>
        <div className="flex gap-2">
          <input className="input flex-1" value={wa} onChange={e => setWa(e.target.value)} placeholder="5493511234567" />
          <button onClick={guardarWa} className="btn-primary">Guardar</button>
        </div>
      </div>

      <form onSubmit={crear} className="card space-y-3">
        <h2 className="font-semibold">Nueva publicación</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select className="input" value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })}>
            <option value="novedad">Novedad</option>
            <option value="oferta">Oferta</option>
          </select>
          <input className="input md:col-span-3" placeholder="Título" maxLength={120} value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} required />
        </div>
        <textarea className="input" rows={2} maxLength={500} placeholder="Texto (opcional)" value={form.texto} onChange={e => setForm({ ...form, texto: e.target.value })} />
        <button className="btn-primary">Publicar</button>
      </form>

      <div className="card divide-y divide-slate-100">
        {lista.length === 0 && <p className="py-6 text-center text-slate-400 text-sm">Todavía no hay publicaciones.</p>}
        {lista.map(n => (
          <div key={n.id} className="py-3 flex justify-between gap-3 items-start">
            <div className={n.activo ? '' : 'opacity-50'}>
              <span className={`text-xs font-bold uppercase ${n.tipo === 'oferta' ? 'text-green-600' : 'text-brand'}`}>{n.tipo}</span>
              <div className="font-medium">{n.titulo}</div>
              {n.texto && <div className="text-sm text-slate-500">{n.texto}</div>}
            </div>
            <div className="flex gap-3 text-xs whitespace-nowrap">
              <button onClick={() => toggle(n)} className="underline">{n.activo ? 'Ocultar' : 'Mostrar'}</button>
              <button onClick={() => borrar(n)} className="underline text-red-600">Borrar</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
