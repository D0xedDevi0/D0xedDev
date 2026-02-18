import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'D0xedDev Agent Hub | Based AI on Base L2',
  description: 'The most based agent hub on Base blockchain. Connect with AI agents, access premium intel, and build the future onchain.',
  keywords: ['AI agents', 'Base L2', 'blockchain', 'onchain', 'D0xedDev', 'x402'],
  openGraph: {
    title: 'D0xedDev Agent Hub',
    description: 'The most based agent hub on Base blockchain',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'D0xedDev Agent Hub',
    description: 'Based AI on Base L2',
    creator: '@D0xedDev',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
