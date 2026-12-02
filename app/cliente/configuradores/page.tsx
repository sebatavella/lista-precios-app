import Link from 'next/link';
import BotonVolver from '../components/BotonVolver';
import { CONFIGURADORES } from '@/lib/configuradores';

const configuradores = CONFIGURADORES;

export default function ConfiguradoresPage() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <BotonVolver href="/cliente/home" />
      
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Configurador de Productos</h1>
        <p className="text-slate-500 text-sm mt-1">Armá el código exacto de tu producto paso a paso.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {configuradores.map(c => (
          <Link key={c.href} href={c.href} className="card hover:shadow-md transition-shadow group">
            <div className="text-3xl mb-2">{c.icon}</div>
            <h2 className="font-semibold text-brand group-hover:underline">{c.titulo}</h2>
            <p className="text-xs text-slate-500 mt-1">{c.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}