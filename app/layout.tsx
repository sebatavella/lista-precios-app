import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hydrom - Lista de Precios',
  description: 'Sistema de Listas de Precios y Pedidos - Hydrom Oleodinámica S.R.L.',
  icons: {
    icon: '/logo-hydrom.png', // Usa el logo como favicon
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        {children}
      </body>
    </html>
  );
}