'use client';
import Agenda from '@/app/components/Agenda';

export default function MiSemanaPage() {
  return <Agenda linkFicha={id => `/distribuidor/cartera/${id}`} />;
}
