import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'Polymarket Top Trades',
  description: 'Top trades by notional + net position per market',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
