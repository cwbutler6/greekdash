import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/ui/logo';
import { getContrastTextColor } from '@/lib/utils/colors';

/** The frame around an event page and a ticket page, in the chapter's color */
export function PublicShell({
  chapter,
  children,
}: {
  chapter: { name: string; slug: string; primaryColor: string | null };
  children: ReactNode;
}) {
  const color = chapter.primaryColor || '#0b3038';
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <header style={{ backgroundColor: color, color: getContrastTextColor(color) }}>
        <div className="mx-auto flex min-h-14 max-w-3xl items-center px-4 py-2">
          <Link href={`/${chapter.slug}`} className="min-w-0 break-words font-semibold hover:underline">
            {chapter.name}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">{children}</main>
      <footer className="px-4 pb-24 pt-6 text-center text-sm text-gray-600">
        <Link href="/" className="inline-flex items-center gap-2">
          Made with <Logo className="text-base" />
        </Link>
      </footer>
    </div>
  );
}
