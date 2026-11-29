import type { Metadata, Viewport } from 'next';
import { Big_Shoulders_Display, Schibsted_Grotesk } from 'next/font/google';
import './globals.css';

const display = Big_Shoulders_Display({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
});

const body = Schibsted_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-body',
});

export const metadata: Metadata = {
  title: 'BUGS Within',
  description: 'IEEE PELS and IEEE CS 15-minute debugging round.',
};

export const viewport: Viewport = {
  themeColor: '#0d2620',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
