"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { logOut } from "@/lib/phone-app";
import Link from "next/link";
import Image from "next/image";
import { getContrastTextColor, getTextColorOnLight } from "@/lib/utils/colors";

// Helper function to get user initials
const getInitials = (name?: string | null): string => {
  if (!name) return "U";
  return name
    .split(" ")
    .map(part => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
};

interface UserMenuProps {
  primaryColor?: string;
  secondaryColor?: string;
  /** The chapter being looked at, for people in more than one */
  chapterSlug?: string;
  /** For a menu at the bottom of the screen */
  openUp?: boolean;
}

export default function UserMenu({ 
  primaryColor = "#0b3038", // GreekDash petrol if no color provided
  secondaryColor = "#ffffff",
  chapterSlug,
  openUp = false,
}: UserMenuProps) {
  const { data: session, status } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  if (status === "loading") {
    return <div className="h-10" />;
  }

  if (!session?.user) {
    return (
      <div className="flex items-center space-x-4">
        <Link
          href="/login"
          className="rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
        >
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        className="flex items-center space-x-2 rounded-full focus:outline-none focus:ring-2 focus:ring-white px-4 py-1"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={`Account menu for ${session.user.name || session.user.email}`}
      >
        <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full">
          {session.user.image ? (
            <Image
              src={session.user.image}
              alt="User avatar"
              fill
              className="object-cover"
            />
          ) : (
            <div 
              className="flex h-full w-full items-center justify-center text-sm font-medium"
              style={{
                backgroundColor: secondaryColor,
                color: getContrastTextColor(secondaryColor)
              }}
            >
              {getInitials(session.user.name) || session.user.email?.charAt(0) || "U"}
            </div>
          )}
        </div>
        <span className={`max-w-40 truncate text-sm font-medium ${openUp ? "text-gray-900" : "hidden xl:block"}`}>
          {session.user.name || session.user.email?.split("@")[0]}
        </span>
      </button>

      {isOpen && (
        <div className={`absolute w-56 ${openUp ? "bottom-full left-0 mb-2" : "right-0 mt-2"} rounded-md bg-white shadow-lg ring-1 ring-gray-200 focus:outline-none z-50`}>
          <div className="px-4 py-3 text-black">
            <p className="text-sm">Signed in as</p>
            <p className="truncate text-sm font-medium">
              {session.user.email}
            </p>
          </div>
          <div className="border-t border-gray-200">
            <div className="py-1">
              {session.user.memberships && session.user.memberships.length > 0 && (
                <div className="px-4 py-2">
                  <p className="text-xs font-semibold uppercase text-gray-500">Chapters</p>
                  <div className="mt-1 space-y-1">
                    {session.user.memberships.map((membership) => (
                      <Link
                        key={membership.id}
                        href={membership.role === 'OWNER' || membership.role === 'ADMIN'
                          ? `/${membership.chapterSlug}/admin`
                          : `/${membership.chapterSlug}/portal`}
                        className="block rounded-md px-2 py-1 text-sm hover:bg-gray-100"
                        onClick={() => setIsOpen(false)}
                      >
                        <span className="text-black">{membership.chapterSlug}</span>
                        <span 
                          className="ml-2 rounded px-1.5 py-0.5 text-xs font-medium"
                          style={{
                            backgroundColor: `${primaryColor}20`, // Using hex with 20% opacity
                            color: getTextColorOnLight(primaryColor)
                          }}
                        >
                          {membership.role.toLowerCase()}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              
              {session.user.memberships && session.user.memberships.length > 0 && (
                <>
                  <Link
                    href={`/${chapterSlug ?? session.user.memberships[0].chapterSlug}/profile`}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    onClick={() => setIsOpen(false)}
                  >
                    Profile
                  </Link>
                  <Link
                    href={`/${chapterSlug ?? session.user.memberships[0].chapterSlug}/profile#phone-app`}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    onClick={() => setIsOpen(false)}
                  >
                    Phone app
                  </Link>
                </>
              )}
              
              <button
                onClick={() => logOut("/")}
                className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-gray-100"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
