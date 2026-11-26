'use client';
import { useState } from 'react';
import { useCarrito } from '@/lib/carrito';
import { ShoppingCart } from 'lucide-react';

export default function AgregarCarritoBoton({ producto }: { producto: any }) {
  const { agregar } = useCarrito();
  const [cantidad, setCantidad] = useState(1);
  const [agregado, setAgregado] = useState(false);

  function handleAgregar() {
    agregar({
      producto_id: producto.id, sku: producto.sku, nombre: producto.nombre,
      moneda: producto.moneda, cantidad, precio_neto: producto.precio_neto,
      iva_pct: producto.iva_pct, imagen_url: producto.imagen_url,
    });
    setAgregado(true);
    setTimeout(() => { setAgregado(false); setCantidad(1); }, 1500);
  }

  return (
    <div className="flex items-center gap-1">
      <input 
        type="number" min="1" value={cantidad}
        onChange={(e) => setCantidad(Math.max(1, Number(e.target.value)))}
        className="w-14 h-8 rounded border border-slate-300 text-center text-xs focus:outline-none focus:ring-1 focus:ring-brand"
      />
      <button 
        onClick={handleAgregar}
        className={`btn-primary text-xs px-2 py-1.5 flex items-center gap-1 ${agregado ? 'bg-green-600 hover:bg-green-700' : ''}`}
      >
        <ShoppingCart size={14} />
        {agregado ? '¡Ok!' : 'Agregar'}
      </button>
    </div>
  );
}