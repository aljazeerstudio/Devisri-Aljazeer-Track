import { cookies } from 'next/headers';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';
import { FormFx } from '@/lib/fx';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata = { title: 'Aljazeer | Software Solutions', description: 'Aljazeer Software Solutions team portal', icons: { icon: '/aljazeer-login.png' } };

export default async function Layout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get('theme')?.value;
  const theme = saved === 'dark' || saved === 'ocean' ? saved : 'classic';
  return (
    <html lang="en" data-theme={theme} className={`${inter.className} ${inter.variable}`}>
      <body>{children}<FormFx /></body>
    </html>
  );
}
