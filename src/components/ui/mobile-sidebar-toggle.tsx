'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MobileSidebarToggleProps {
  chapterSlug: string;
}

export function MobileSidebarToggle({ chapterSlug }: MobileSidebarToggleProps) {
  const [isOpen, setIsOpen] = useState(false);
  
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  // Close the menu after a link in it is used
  useEffect(() => setIsOpen(false), [pathname]);

  // The sidebar is server rendered, so show and hide it by its id
  useEffect(() => {
    const sidebar = document.getElementById(`mobile-sidebar-${chapterSlug}`);
    sidebar?.classList.toggle('hidden', !isOpen);
    if (!isOpen) return;

    // Also close it on Escape, a tap beside it, or a tap on the page already open
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (buttonRef.current?.contains(target)) return;
      if (!sidebar?.contains(target) || target.closest('a')) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && setIsOpen(false);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, chapterSlug]);
  
  return (
    <Button 
      ref={buttonRef}
      variant="ghost" 
      size="icon" 
      onClick={() => setIsOpen(!isOpen)}
      aria-expanded={isOpen}
      className="lg:hidden"
      aria-label="Toggle sidebar navigation"
    >
      {isOpen ? (
        <X className="h-6 w-6" />
      ) : (
        <Menu className="h-6 w-6" />
      )}
    </Button>
  );
}
