'use client';

import { useSession } from 'next-auth/react';
import Link from 'next/link';

interface AdminLinkButtonProps {
  chapterSlug: string;
  href?: string;
  label?: string;
}

/** A link only this chapter's own admins see */
export function AdminLinkButton({ chapterSlug, href = `/${chapterSlug}/admin`, label = 'Admin Dashboard' }: AdminLinkButtonProps) {
  const { data: session } = useSession();

  const hasAdminAccess = session?.user?.memberships?.some(
    (membership) => 
      membership.chapterSlug === chapterSlug && 
      (membership.role === 'ADMIN' || membership.role === 'OWNER')
  );
  if (!hasAdminAccess) return null;

  return (
    <Link href={href} className="font-semibold underline-offset-4 hover:underline">
      {label}
    </Link>
  );
}
