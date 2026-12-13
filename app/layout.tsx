import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { getWorkspaceStore } from '@/lib/sqlite-db';
import { INITIAL_WORKSPACE_DATA } from '@/lib/seed-data';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const APP_DESCRIPTION =
  'Team workspace for managing projects, live service health checks, shared tools, team directory, and SQLite backups.';

export async function generateMetadata(): Promise<Metadata> {
  let teamName = INITIAL_WORKSPACE_DATA.settings.teamName || 'Team Workspace';
  try {
    const savedName = getWorkspaceStore()
      .getWorkspace()
      .data.settings.teamName?.trim();
    if (savedName) {
      teamName = savedName;
    }
  } catch {
    // Fallback to initial team name during static analysis or cold boot
  }

  return {
    title: teamName,
    description: APP_DESCRIPTION,
    openGraph: {
      title: teamName,
      description: APP_DESCRIPTION,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: teamName,
      description: APP_DESCRIPTION,
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans bg-[#060913] text-slate-100 selection:bg-sky-500/30 selection:text-sky-100 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
