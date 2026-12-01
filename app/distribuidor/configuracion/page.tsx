'use client';
import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function ConfiguracionDistribuidor() {
  const supabase = createClient();
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [color, setColor] = useState('#1e40af');
  const [telefono, setTelefono] = useState('');
  const [guardandoTel, setGuardandoTel] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [ok, setOk] = useState<string | null>(null);

  async function cargarDatos() {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase
        .from('clientes')
        .select('logo_url, color_primario, telefono')
        .eq('id', user.id)
        .single();
      
      if (data) {
        setLogoUrl(data.logo_url);
        setColor(data.color_primario || '#1e40af');
        setTelefono(data.telefono || '');
      }
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('color', color);

    const res = await fetch('/api/upload-logo', { method: 'POST', body: formData });
    const json = await res.json();
    setSubiendo(false);

    if (res.ok) {
      setLogoUrl(json.url);
      setOk('Logo actualizado correctamente');
      setTimeout(() => setOk(null), 3000);
    } else {
      alert('Error: ' + json.error);
    }
  }

  async function guardarColor() {
    setGuardando(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      const { error } = await supabase
        .from('clientes')
        .update({ color_primario: color })
        .eq('id', user.id);
        
      if (error) {
        alert('Error al guardar: ' + error.message);
      } else {
        setOk('Color guardado correctamente');
        setTimeout(() => setOk(null), 3000);
        await cargarDatos(); // Recargamos los datos para confirmar
      }
    }
    setGuardando(false);
  }

  async function guardarTelefono() {
    setGuardandoTel(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { error } = await supabase
        .from('clientes')
        .update({ telefono: telefono.trim() || null })
        .eq('id', user.id);
      if (error) alert('Error al guardar: ' + error.message);
      else { setOk('Teléfono guardado correctamente'); setTimeout(() => setOk(null), 3000); }
    }
    setGuardandoTel(false);
  }

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <h1 className="text-2xl font-semibold">Configuración de Marca</h1>
      <p className="text-sm text-slate-500">Personalizá tu marca y tus datos de contacto.</p>

      {ok && <div className="bg-green-50 text-green-700 p-3 rounded text-sm">{ok}</div>}

      <div className="card space-y-6">
        <div>
          <label className="text-sm font-medium">Tu Logo (PNG o JPG)</label>
          <div className="flex items-center gap-4 mt-2">
            {logoUrl ? <img src={logoUrl} alt="Logo" className="h-16 object-contain border p-1 rounded bg-white" /> : <div className="h-16 w-32 bg-slate-100 rounded flex items-center justify-center text-xs text-slate-400 border">Sin logo</div>}
            <input type="file" accept="image/*" onChange={handleFile} className="input" disabled={subiendo} />
          </div>
          {subiendo && <p className="text-xs text-brand mt-1">Subiendo imagen...</p>}
        </div>

        <div>
          <label className="text-sm font-medium">Teléfono / WhatsApp principal (aparece en tus cotizaciones y pedidos, y es el WhatsApp que ven tus clientes que no tienen vendedor asignado). Con código de país, ej: 5493511234567</label>
          <div className="flex gap-2 mt-2">
            <input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Ej: 351 1234567" className="input flex-1" />
            <button onClick={guardarTelefono} disabled={guardandoTel} className="btn-primary">
              {guardandoTel ? '...' : 'Guardar Teléfono'}
            </button>
          </div>
        </div>

        <div>
          <label className="text-sm font-medium">Color Primario</label>
          <div className="flex gap-2 mt-2">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 rounded cursor-pointer border" />
            <input type="text" value={color} onChange={(e) => setColor(e.target.value)} className="input flex-1" />
            <button onClick={guardarColor} disabled={guardando} className="btn-primary">
              {guardando ? '...' : 'Guardar Color'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}