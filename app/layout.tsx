import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NightHub | Team Collaboration Workspace',
  description:
    'Team workspace for managing projects, live service health checks, shared tools, team directory, and SQLite backups.',
  openGraph: {
    title: 'NightHub | Team Collaboration Workspace',
    description:
      'Team workspace for managing projects, live service health checks, shared tools, team directory, and SQLite backups.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NightHub | Team Collaboration Workspace',
    description:
      'Team workspace for managing projects, live service health checks, shared tools, team directory, and SQLite backups.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`dark ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans bg-[#020308] text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-100 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
