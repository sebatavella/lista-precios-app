'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ItemCarrito, Moneda } from './types';

type CarritoContextType = {
  items: ItemCarrito[];
  agregar: (item: ItemCarrito) => void;
  quitar: (producto_id: string) => void;
  actualizarCantidad: (producto_id: string, cantidad: number) => void;
  limpiar: (moneda?: Moneda) => void;
  totalItems: number;
};

const CarritoContext = createContext<CarritoContextType | null>(null);

export function CarritoProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ItemCarrito[]>([]);
  const [mounted, setMounted] = useState(false);

  // Cargar de localStorage al iniciar
  useEffect(() => {
    const saved = localStorage.getItem('carrito_v1');
    if (saved) {
      try { setItems(JSON.parse(saved)); } catch (e) {}
    }
    setMounted(true);
  }, []);

  // Guardar en localStorage cuando cambia
  useEffect(() => {
    if (mounted) localStorage.setItem('carrito_v1', JSON.stringify(items));
  }, [items, mounted]);

  function agregar(nuevo: ItemCarrito) {
    setItems(prev => {
      const existe = prev.find(i => i.producto_id === nuevo.producto_id);
      if (existe) {
        return prev.map(i => i.producto_id === nuevo.producto_id 
          ? { ...i, cantidad: i.cantidad + nuevo.cantidad } 
          : i
        );
      }
      return [...prev, nuevo];
    });
  }

  function quitar(id: string) {
    setItems(prev => prev.filter(i => i.producto_id !== id));
  }

  function actualizarCantidad(id: string, cantidad: number) {
    if (cantidad <= 0) return quitar(id);
    setItems(prev => prev.map(i => i.producto_id === id ? { ...i, cantidad } : i));
  }

  function limpiar(moneda?: Moneda) {
    if (moneda) setItems(prev => prev.filter(i => i.moneda !== moneda));
    else setItems([]);
  }

  const totalItems = items.reduce((acc, i) => acc + i.cantidad, 0);

  return (
    <CarritoContext.Provider value={{ items, agregar, quitar, actualizarCantidad, limpiar, totalItems }}>
      {children}
    </CarritoContext.Provider>
  );
}

export function useCarrito() {
  const ctx = useContext(CarritoContext);
  if (!ctx) throw new Error('useCarrito debe usarse dentro de CarritoProvider');
  return ctx;
}