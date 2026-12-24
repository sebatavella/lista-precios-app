'use client';
import { useParams } from 'next/navigation';
import FichaCuenta from '@/app/components/FichaCuenta';

export default function FichaVendedorPage() {
  const { id } = useParams<{ id: string }>();
  return <FichaCuenta cuentaId={id} volver={{ href: '/distribuidor/cartera', texto: 'Mi cartera' }}
    linkDoc={doc => doc.tipo_documento === 'cotizacion' ? `/distribuidor/cotizaciones/${doc.id}` : null} />;
}
