'use client';
import { useParams } from 'next/navigation';
import FichaCuenta from '@/app/components/FichaCuenta';

export default function FichaAdminPage() {
  const { id } = useParams<{ id: string }>();
  return <FichaCuenta cuentaId={id} volver={{ href: '/admin/cartera', texto: 'Cartera' }} />;
}
