'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isActiveLink } from '@/lib/active-link';

/** The member portal's menu on a computer. The first link is its home page. */
export function PortalNav({ links }: { links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav className="hidden lg:flex space-x-6">
      {links.map(({ href, label }) => {
        const active = isActiveLink(pathname, href, links[0].href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={active ? 'font-medium' : 'opacity-80 hover:opacity-100 transition-opacity'}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
