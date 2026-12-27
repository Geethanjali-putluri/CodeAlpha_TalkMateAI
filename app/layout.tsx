import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/components/AppProviders';

export const metadata: Metadata = {
  title: 'TalkMate AI — Speak any language, connect with everyone',
  description:
    'A multilingual translation and communication assistant with tone refinement, grammar correction, voice input, and cloud-synced history.',
  openGraph: {
    title: 'TalkMate AI — Speak any language, connect with everyone',
    description:
      'A multilingual translation and communication assistant with tone refinement, grammar correction, voice input, and cloud-synced history.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TalkMate AI — Speak any language, connect with everyone',
    description:
      'A multilingual translation and communication assistant with tone refinement, grammar correction, voice input, and cloud-synced history.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        suppressHydrationWarning
        className="bg-[#F8F9FC] text-slate-900 dark:bg-[#0B1020] dark:text-slate-100 font-sans antialiased selection:bg-indigo-200 selection:text-indigo-950 dark:selection:bg-indigo-500/30 dark:selection:text-indigo-100"
      >
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
