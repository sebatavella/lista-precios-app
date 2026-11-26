'use client';
import { MessageCircle } from 'lucide-react';

export default function ConsultarWhatsAppBoton({ producto }: { producto: any }) {
  // Idealmente este número viene de la tabla vendedores o config
  // Para simplificar, lo dejamos hardcodeado acá o lo traemos por prop
  const telefono = '5491100000000'; 
  
  const mensaje = encodeURIComponent(
    `Hola, quisiera consultar el precio del siguiente producto:\n\n` +
    `SKU: ${producto.sku}\n` +
    `Nombre: ${producto.nombre}\n` +
    `Tipo: ${producto.tipo || '-'}`
  );

  return (
    <a 
      href={`https://wa.me/${telefono}?text=${mensaje}`}
      target="_blank"
      rel="noopener noreferrer"
      className="btn-ghost text-xs px-3 py-1.5 flex items-center gap-1.5 border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
    >
      <MessageCircle size={14} />
      Consultar
    </a>
  );
}