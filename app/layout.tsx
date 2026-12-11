import type { Metadata } from 'next';
import './globals.css';
import RegistrarSW from './components/RegistrarSW';

export const metadata: Metadata = {
  title: 'Hydrom - Lista de Precios',
  description: 'Sistema de Listas de Precios y Pedidos - Hydrom Oleodinámica S.R.L.',
  icons: {
    icon: '/logo-hydrom.png', // Usa el logo como favicon
    apple: '/icon-192.png',
  },
  appleWebApp: { capable: true, title: 'Hydrom', statusBarStyle: 'default' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <RegistrarSW />
        {children}
      </body>
    </html>
  );
}