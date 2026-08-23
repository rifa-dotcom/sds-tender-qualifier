import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

// ---------------------------------------------------------------------------
// Fonts are linked at runtime rather than fetched through next/font at build
// time. That keeps `npm run build` working on machines and CI runners with no
// outbound access to fonts.googleapis.com, and the stack in globals.css falls
// back to system faces cleanly if the link never resolves.
//
// To self-host instead: drop the .woff2 files into public/fonts, replace the
// two <link> tags below with @font-face rules in globals.css, and nothing else
// needs to change.
// ---------------------------------------------------------------------------

export const metadata: Metadata = {
  title: 'Tender Qualification — SDS Manager',
  description: 'Decide whether a tender is worth bidding, with the clause that proves it.',
};

const NAV = [
  { href: '/', label: 'Analyse' },
  { href: '/compare', label: 'Compare' },
  { href: '/config', label: 'Configuration' },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap"
        />
      </head>
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-40 border-b border-ink-line bg-ink">
          <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="hazard-mark flex h-5 w-5 items-center justify-center bg-amber-brand" aria-hidden />
              <span className="display text-[14px] leading-none text-white">Tender Qualification</span>
            </Link>
            <nav className="flex items-center gap-1" aria-label="Main">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded px-2.5 py-1.5 text-[13px] text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <span className="eyebrow ml-auto hidden text-white/35 sm:block">SDS Manager</span>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
