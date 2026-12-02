export type ConfiguradorKey = 'bombas' | 'vcd' | 'vce' | 'vcm' | 'cetop';

export const CONFIGURADORES: {
  key: ConfiguradorKey; href: string; icon: string; titulo: string; desc: string; cta: string; ctaDesc: string;
}[] = [
  { key: 'bombas', href: '/cliente/configurador-bombas', icon: '💧', titulo: 'Bombas a Engranaje', desc: 'G0, G1A, G1AE, G2B, etc.',
    cta: '🛠️ Configurar Bomba', ctaDesc: 'Armá tu bomba paso a paso eligiendo serie, giro, eje, toma, cuerpo y tapa.' },
  { key: 'vcd', href: '/cliente/configurador-vcd', icon: '🎛️', titulo: 'Válvulas Monoblock VCD', desc: 'VCD 40, VCD 50, VCD 80.',
    cta: '🛠️ Configurar VCD', ctaDesc: 'Armá tu válvula monoblock VCD paso a paso.' },
  { key: 'vce', href: '/cliente/configurador-vce', icon: '⚡', titulo: 'Válvulas Modulares VCE', desc: 'VCE 40 con control eléctrico.',
    cta: '🛠️ Configurar VCE', ctaDesc: 'Armá tu válvula modular VCE paso a paso.' },
  { key: 'vcm', href: '/cliente/configurador-vcm', icon: '⚙️', titulo: 'Válvulas Modulares VCM', desc: 'VCM 60 y VCM 120.',
    cta: '🛠️ Configurar VCM', ctaDesc: 'Armá tu válvula modular VCM paso a paso.' },
  { key: 'cetop', href: '/cliente/configurador-cetop', icon: '🔌', titulo: 'Electroválvulas CETOP', desc: 'CETOP 3 y CETOP 5.',
    cta: '🛠️ Configurar CETOP', ctaDesc: 'Armá tu electroválvula CETOP paso a paso.' },
];

export const CONFIGURADOR_KEYS = CONFIGURADORES.map(c => c.key) as ConfiguradorKey[];
export const configuradorPorKey = (k: string | null | undefined) => CONFIGURADORES.find(c => c.key === k) ?? null;
