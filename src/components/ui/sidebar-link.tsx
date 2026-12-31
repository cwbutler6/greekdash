'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface SidebarLinkProps {
  href: string;
  children: ReactNode;
  badge?: ReactNode;
  exactMatch?: boolean;
  /** Pages under this one that have their own links in the menu */
  except?: string[];
}

export function SidebarLink({ 
  href, 
  children, 
  badge,
  exactMatch = false,
  except
}: SidebarLinkProps) {
  const pathname = usePathname();
  
  // Check if the current path matches this link
  const isActive = exactMatch 
    ? pathname === href
    : pathname.startsWith(href) && !except?.some((path) => pathname.startsWith(path));
  
  // On a short screen the current page can be below the fold of the menu
  const linkRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (isActive) linkRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [isActive]);
  
  return (
    <Link 
      ref={linkRef}
      href={href} 
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        "flex items-center gap-3 rounded-bl-[10px] px-3 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        isActive 
          ? "bg-sidebar-primary text-sidebar-primary-foreground font-bold focus-visible:ring-inset focus-visible:ring-sidebar-primary-foreground" 
          : "hover:bg-sidebar-accent text-sidebar-foreground font-medium"
      )}
    >
      {children}
      {badge && <div className="ml-auto">{badge}</div>}
    </Link>
  );
}
