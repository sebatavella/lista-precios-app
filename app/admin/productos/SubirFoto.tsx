'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function SubirFoto({ 
  productoId, 
  fotoActual 
}: { 
  productoId: string, 
  fotoActual: string | null 
}) {
  const supabase = createClient();
  const [subiendo, setSubiendo] = useState(false);
  const [url, setUrl] = useState(fotoActual);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setSubiendo(true);
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const json = await res.json();
    
    if (res.ok) {
      // Actualizamos el producto con la nueva URL
      await supabase.from('productos').update({ imagen_url: json.url, imagen_generica: false }).eq('id', productoId);
      setUrl(json.url);
    } else {
      alert('Error al subir la foto');
    }
    setSubiendo(false);
  }

  return (
    <div className="flex items-center gap-2">
      {url ? (
        <img src={url} alt="Foto" className="w-10 h-10 object-cover rounded border" />
      ) : (
        <div className="w-10 h-10 bg-slate-100 rounded border flex items-center justify-center text-[10px] text-slate-400">Sin foto</div>
      )}
      <label className="cursor-pointer text-xs text-brand underline">
        {subiendo ? 'Subiendo...' : 'Cambiar'}
        <input type="file" accept="image/*" className="hidden" onChange={handleFile} disabled={subiendo} />
      </label>
    </div>
  );
}