import type { Metadata, Viewport } from 'next';
import { Anton, Barlow, Barlow_Condensed } from 'next/font/google';
import { CartProvider } from '@/components/cart/CartProvider';
import './globals.css';

/* As mesmas famílias e pesos que o HTML original pedia ao Google Fonts.
   next/font baixa na hora do build e serve do próprio site. */
const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-anton', display: 'swap' });
const barlow = Barlow({
  weight: ['400', '500', '600', '700'], style: ['normal', 'italic'],
  subsets: ['latin'], variable: '--font-barlow', display: 'swap',
});
const barlowCondensed = Barlow_Condensed({
  weight: ['500', '600', '700'], subsets: ['latin'], variable: '--font-barlow-condensed', display: 'swap',
});

export const metadata: Metadata = {
  title: 'Pizzaria Chefe Paulista — Cardápio',
  description: 'Cardápio digital da Pizzaria Chefe Paulista — Bela Aurora, Cariacica - ES.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-tema="claro" className={`${anton.variable} ${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
