'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { normalizeFolder } from '@/lib/folder-path';

/**
 * The open folder, kept in the address so the list and the upload box agree
 * on it and the browser's back button works.
 */
export function useCurrentFolder() {
  const pathname = usePathname();
  const folder = normalizeFolder(useSearchParams().get('folder'));
  const openFolder = (path: string) =>
    window.history.pushState(null, '', path === '/' ? pathname : `${pathname}?folder=${encodeURIComponent(path)}`);
  return [folder, openFolder] as const;
}
