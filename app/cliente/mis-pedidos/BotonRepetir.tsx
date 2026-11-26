'use client';
import { useCarrito } from '@/lib/carrito';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function BotonRepetir({ items }: { items: any[] }) {
  const { agregar, limpiar } = useCarrito();
  const router = useRouter();
  const [cargando, setCargando] = useState(false);

  function repetir() {
    if (!confirm('Esto va a reemplazar el contenido actual de tu carrito. ¿Continuar?')) return;
    
    setCargando(true);
    limpiar(); // Vaciamos el carrito actual

    // Agregamos cada item
    items.forEach(item => {
      agregar({
        producto_id: item.producto_id,
        sku: item.sku_snapshot,
        nombre: item.nombre_snapshot,
        moneda: item.moneda || 'ARS', // Fallback por si no viene
        cantidad: item.cantidad,
        precio_neto: item.precio_neto_snapshot,
        iva_pct: item.iva_pct_snapshot,
        imagen_url: null // Podríamos traerla, pero no es crítica
      });
    });

    router.push('/cliente/carrito');
  }

  return (
    <button 
      onClick={repetir} 
      disabled={cargando}
      className="btn-ghost text-xs px-3 py-1.5 flex items-center gap-1.5"
    >
      🔄 {cargando ? 'Cargando...' : 'Repetir Pedido'}
    </button>
  );
}