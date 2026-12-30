'use client';

import { useState, useEffect } from 'react';
import { Menu, X, Home, Calendar, Users, DollarSign, FileText, Settings, Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import UserMenu from '@/components/user-menu';
import { cn } from '@/lib/utils';
import { getContrastTextColor } from '@/lib/utils/colors';
import { isActiveLink } from '@/lib/active-link';

interface NavigationLink {
  href: string;
  label: string;
  isActive?: boolean;
}

interface MobileNavigationProps {
  chapterSlug: string;
  navigationLinks: NavigationLink[];
  isAdmin: boolean;
  primaryColor: string;
  backgroundColor: string;
}

const getIconForLabel = (label: string) => {
  switch (label.toLowerCase()) {
    case 'dashboard':
      return <Home className="h-5 w-5" />;
    case 'events':
      return <Calendar className="h-5 w-5" />;
    case 'members':
      return <Users className="h-5 w-5" />;
    case 'dues':
      return <DollarSign className="h-5 w-5" />;
    case 'files':
      return <FileText className="h-5 w-5" />;
    default:
      return <Home className="h-5 w-5" />;
  }
};

export function MobileNavigation({ 
  chapterSlug, 
  navigationLinks, 
  isAdmin, 
  primaryColor, 
  backgroundColor 
}: MobileNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  // Close menu when route changes
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && setIsOpen(false);
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  // Prevent body scroll when menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    
    // Cleanup on unmount
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  const toggleMenu = () => {
    setIsOpen(!isOpen);
  };

  const activeStyle = { backgroundColor: primaryColor, color: getContrastTextColor(primaryColor) };
  const isLinkActive = (href: string) => isActiveLink(pathname, href, `/${chapterSlug}/portal`);

  return (
    <>
      {/* Mobile Menu Toggle Button */}
      <Button 
        variant="ghost" 
        size="icon" 
        onClick={toggleMenu}
        className="lg:hidden text-current hover:bg-white/10 hover:text-current"
        aria-label="Toggle navigation menu"
        aria-expanded={isOpen}
      >
        {isOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <Menu className="h-6 w-6" />
        )}
      </Button>

      {/* Mobile Menu Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-50 lg:hidden"
          onClick={toggleMenu}
        >
          <div className="absolute inset-0 bg-black/50" />
        </div>
      )}

      {/* Mobile Menu Panel */}
      <div 
        className={cn(
          "fixed top-0 right-0 z-50 h-full w-80 max-w-[85vw] transform transition-all duration-300 ease-in-out lg:hidden",
          isOpen ? "translate-x-0" : "invisible translate-x-full"
        )}
        style={{ backgroundColor }}
      >
        {/* Menu Header */}
        <div 
          className="flex h-16 items-center justify-between px-4"
          style={activeStyle}
        >
          <h2 className="text-lg font-semibold">Navigation</h2>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={toggleMenu}
            aria-label="Close menu"
            className="text-current hover:bg-white/10 hover:text-current"
          >
            <X className="h-6 w-6" />
          </Button>
        </div>

        {/* Menu Content */}
        <div className="flex h-[calc(100%-4rem)] flex-col">
          {/* Navigation Links */}
          <nav className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
            <ul className="space-y-2">
              {navigationLinks.map((link) => {
                const isActive = isLinkActive(link.href);
                
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className={cn(
                        "flex items-center space-x-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors",
                        isActive
                          ? ""
                          : "text-gray-700 hover:bg-gray-100"
                      )}
                      style={isActive ? activeStyle : undefined}
                      onClick={() => setIsOpen(false)}
                    >
                      {getIconForLabel(link.label)}
                      <span>{link.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-6 space-y-2 border-t border-gray-200 pt-6">
              <Link
                href={`/${chapterSlug}`}
                className="flex items-center space-x-3 rounded-lg px-3 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100"
              >
                <Globe className="h-5 w-5" />
                <span>Public Website</span>
              </Link>
              {isAdmin && (
                <Link
                  href={`/${chapterSlug}/admin`}
                  className="flex items-center space-x-3 rounded-lg px-3 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100"
                >
                  <Settings className="h-5 w-5" />
                  <span>Admin Dashboard</span>
                </Link>
              )}
            </div>
          </nav>

          {/* User Menu at Bottom */}
          <div className="border-t border-gray-200 p-4">
            <UserMenu 
              chapterSlug={chapterSlug}
              openUp
              primaryColor={primaryColor}
            />
          </div>
        </div>
      </div>
    </>
  );
}