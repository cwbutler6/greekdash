'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MobileSidebarToggleProps {
  chapterSlug: string;
}

export function MobileSidebarToggle({ chapterSlug }: MobileSidebarToggleProps) {
  const [isOpen, setIsOpen] = useState(false);
  
  const pathname = usePathname();

  // Close the menu after a link in it is used
  useEffect(() => setIsOpen(false), [pathname]);

  // The sidebar is server rendered, so show and hide it by its id
  useEffect(() => {
    const sidebar = document.getElementById(`mobile-sidebar-${chapterSlug}`);
    sidebar?.classList.toggle('hidden', !isOpen);
  }, [isOpen, chapterSlug]);
  
  return (
    <Button 
      variant="ghost" 
      size="icon" 
      onClick={() => setIsOpen(!isOpen)}
      aria-expanded={isOpen}
      className="md:hidden"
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
