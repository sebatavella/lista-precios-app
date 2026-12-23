'use client';
import MiCartera from '@/app/components/MiCartera';

export default function CarteraVendedorPage() {
  return <MiCartera linkFicha={id => `/distribuidor/cartera/${id}`} />;
}
