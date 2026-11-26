import Link from 'next/link';
import BotonVolver from '../components/BotonVolver';

const calculadoras = [
  { href: '/cliente/herramientas/canerias', icon: '📏', titulo: 'Cañerías', desc: 'Diámetros de aspiración, presión y retorno.' },
  { href: '/cliente/herramientas/cilindros', icon: '🔧', titulo: 'Cilindros', desc: 'Velocidad, fuerza, pandeo y tiempos.' },
  { href: '/cliente/herramientas/centrales', icon: '🏭', titulo: 'Centrales', desc: 'Potencia del motor y volumen de tanque.' },
  { href: '/cliente/herramientas/bombas', icon: '💧', titulo: 'Cubicar Bombas', desc: 'Desplazamiento y caudal de engranajes.' },
  { href: '/cliente/herramientas/motores', icon: '⚙️', titulo: 'Motores', desc: 'Selección de motores orbitales.' },
];

export default function HerramientasPage() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <BotonVolver href="/cliente/home" />
      
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Herramientas Técnicas</h1>
        <p className="text-slate-500 text-sm mt-1">Calculadoras de ingeniería hidráulica.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {calculadoras.map(c => (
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