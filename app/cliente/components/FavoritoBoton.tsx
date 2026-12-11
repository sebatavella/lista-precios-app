'use client';
import { useEffect, useState } from 'react';

// Los favoritos del usuario se piden una sola vez y se comparten entre todos los botones de la página.
let cache: Set<string> | null = null;
let pedido: Promise<void> | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach(f => f());
function cargar() {
  if (!pedido) pedido = fetch('/api/favoritos').then(r => r.json()).then(j => { cache = new Set(j.ids ?? []); avisar(); }).catch(() => { cache = new Set(); pedido = null; });
  return pedido;
}

export default function FavoritoBoton({ productoId }: { productoId: string }) {
  const [, forzar] = useState(0);
  useEffect(() => {
    const f = () => forzar(n => n + 1);
    oyentes.add(f); cargar();
    return () => { oyentes.delete(f); };
  }, []);
  const activo = !!cache?.has(productoId);

  async function alternar(e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (!cache) return;
    const quiere = !cache.has(productoId);
    if (quiere) cache.add(productoId); else cache.delete(productoId);
    avisar();
    const res = await fetch('/api/favoritos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ producto_id: productoId, favorito: quiere }) });
    if (!res.ok) { if (quiere) cache.delete(productoId); else cache.add(productoId); avisar(); }
  }

  return (
    <button onClick={alternar} title={activo ? 'Quitar de favoritos' : 'Agregar a favoritos'} aria-label="Favorito"
      className="absolute top-1 right-1 w-8 h-8 rounded-full bg-white/90 border border-slate-200 text-lg leading-none flex items-center justify-center hover:bg-white">
      <span className={activo ? 'text-red-500' : 'text-slate-300'}>{activo ? '♥' : '♡'}</span>
    </button>
  );
}
