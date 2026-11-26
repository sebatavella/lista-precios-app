'use client';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

export default function BotonVolver({ href }: { href?: string }) {
  const router = useRouter();
  return (
    <button 
      onClick={() => href ? router.push(href) : router.back()} 
      className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand mb-4"
    >
      <ArrowLeft size={16} /> Volver
    </button>
  );
}