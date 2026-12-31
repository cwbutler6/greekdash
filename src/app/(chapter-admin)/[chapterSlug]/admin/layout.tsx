import { ReactNode } from 'react';
import { requireChapterAccess } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { MembershipRole } from '@/generated/prisma';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { ONLINE_PAYMENTS_ENABLED } from '@/lib/payments-flag';
import { Badge } from '@/components/ui/badge';
import { Calendar, CreditCard, FileText, Settings, Users, Images, DollarSign, PiggyBank, Receipt, ArrowLeftRight, Globe, History } from 'lucide-react';
import { MobileSidebarToggle } from '@/components/ui/mobile-sidebar-toggle';
import { UserDropdown } from '@/components/ui/user-dropdown';
import { Logo } from '@/components/ui/logo';
import { SidebarLink } from '@/components/ui/sidebar-link';

export const metadata = {
  title: 'Admin Dashboard',
};

export const dynamic = 'force-dynamic';

type AdminLayoutProps = {
  children: ReactNode;
  params: Promise<{ chapterSlug: string }>;
};

export default async function AdminLayout({ children, params }: AdminLayoutProps) {
  // In Next.js 15, params is now a Promise that needs to be awaited
  const { chapterSlug } = await params;
  
  // This will redirect if user isn't authenticated or doesn't have access to this chapter
  const { user, membership } = await requireChapterAccess(chapterSlug);
  
  // Check if user has admin privileges
  if (membership.role !== MembershipRole.ADMIN && membership.role !== MembershipRole.OWNER) {
    redirect(`/${chapterSlug}/portal`);
  }

  // Get chapter details for the sidebar
  const chapter = await prisma.chapter.findUnique({
    where: {
      slug: chapterSlug,
    },
    include: {
      subscription: true,
      memberships: {
        where: { role: MembershipRole.PENDING_MEMBER },
      },
    },
  });

  if (!chapter) {
    return <div>Chapter not found</div>;
  }

  // Count of pending members for the badge
  const pendingMembersCount = chapter.memberships.length;

  // With payments off there is nothing to do on Billing, unless a plan was already bought
  const showBilling =
    ONLINE_PAYMENTS_ENABLED || (chapter.subscription?.plan ?? 'FREE') !== 'FREE';

  return (
    <div className="flex min-h-screen">
      {/* The menu is a drawer on phones and tablets. The column carries its color down to the end of a long page. */}
      <div data-sidebar-column className="lg:w-64 lg:shrink-0 lg:bg-sidebar">
      <aside id={`mobile-sidebar-${chapterSlug}`} className="hidden lg:block w-64 bg-sidebar text-sidebar-foreground p-3 pb-8 space-y-1 fixed lg:sticky z-30 left-0 top-16 lg:top-0 h-[calc(100dvh-4rem)] lg:h-dvh overflow-y-auto">
          <Link href={`/${chapterSlug}/admin`} className="hidden lg:flex px-3 pt-3 pb-5">
            <Logo tone="dark" />
          </Link>
          <SidebarLink
            href={`/${chapterSlug}/admin`}
            exactMatch
          >
            <Settings size={18} className="flex-shrink-0" />
            <span>Chapter Overview</span>
          </SidebarLink>
          
          {/* Members Section */}
          <div className="pt-2 pb-1">
            <p className="text-sm text-secondary/75 px-3">Members</p>
          </div>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/invites`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0"><path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><path d="M16 19h6"/><path d="M19 16v6"/></svg>
            <span>Invite Members</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/pending`}
            badge={pendingMembersCount > 0 ? (
              <Badge variant="secondary">{pendingMembersCount}</Badge>
            ) : undefined}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg>
            <span>Pending Members</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/members`}
          >
            <Users size={18} className="flex-shrink-0" />
            <span>Members List</span>
          </SidebarLink>
          
          {/* Chapter Management Section */}
          <div className="pt-2 pb-1">
            <p className="text-sm text-secondary/75 px-3">Management</p>
          </div>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/events`}
          >
            <Calendar size={18} className="flex-shrink-0" />
            <span>Events</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/finance`}
            except={['dues', 'budgets', 'expenses', 'transactions'].map(
              (page) => `/${chapterSlug}/admin/finance/${page}`
            )}
          >
            <DollarSign size={18} className="flex-shrink-0" />
            <span>Finance Dashboard</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/finance/dues`}
          >
            <CreditCard size={18} className="flex-shrink-0" />
            <span>Dues Management</span>
          </SidebarLink>

          <SidebarLink href={`/${chapterSlug}/admin/finance/budgets`}>
            <PiggyBank size={18} className="flex-shrink-0" />
            <span>Budgets</span>
          </SidebarLink>

          <SidebarLink href={`/${chapterSlug}/admin/finance/expenses`}>
            <Receipt size={18} className="flex-shrink-0" />
            <span>Expenses</span>
          </SidebarLink>

          <SidebarLink href={`/${chapterSlug}/admin/finance/transactions`}>
            <ArrowLeftRight size={18} className="flex-shrink-0" />
            <span>Transactions</span>
          </SidebarLink>

          <SidebarLink href={`/${chapterSlug}/admin/history`}>
            <History size={18} className="flex-shrink-0" />
            <span>Change History</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/broadcasts`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0"><path d="m9.82 2.79 9.63 9.63c.97.97 1.41 2.2 1.27 3.34-.14 1.15-.92 2.1-1.91 2.83l-8.78-8.78-4.85 4.85a2.15 2.15 0 0 1-3.03-3.04l5.5-5.5c.58-.58 1.52-.58 2.1 0h.07Z"/><path d="m9.85 8.79-1.34 3.1a5 5 0 0 0 4.76 7.71c1.13 0 2.2-.38 3.05-1.1l-6.47-9.7Z"/><path d="M9.82 2.79 2.2 9.78l4.85 4.85 8.5-8.5-5.73-3.34Z"/></svg>
            <span>Broadcasts</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/files`}
          >
            <FileText size={18} className="flex-shrink-0" />
            <span>Files</span>
          </SidebarLink>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/gallery`}
          >
            <Images size={18} className="flex-shrink-0" />
            <span>Gallery</span>
          </SidebarLink>

          <SidebarLink href={`/${chapterSlug}/admin/website`}>
            <Globe size={18} className="flex-shrink-0" />
            <span>Website</span>
          </SidebarLink>

          <SidebarLink 
            href={`/${chapterSlug}/admin/audit-logs`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0"><path d="M12 13V7"/><path d="M15.45 11h-8.9"/><path d="M7 19l1-4"/><path d="M17 5l-1 4"/><path d="M17 19l-1-4"/><path d="M7 5l1 4"/><path d="M17.28 3.5A10 10 0 0 0 7.72 3.5"/><path d="M20.5 16.28A10 10 0 0 0 20.5 6.72"/><path d="M3.5 16.28A10 10 0 0 0 3.5 6.72"/><path d="M7.72 20.5a10 10 0 0 0 9.56 0"/></svg>
            <span>Audit Logs</span>
          </SidebarLink>
          
          {/* Admin Settings Section */}
          <div className="pt-2 pb-1">
            <p className="text-sm text-secondary/75 px-3">Settings</p>
          </div>
          
          <SidebarLink 
            href={`/${chapterSlug}/admin/settings`}
          >
            <Settings size={18} className="flex-shrink-0" />
            <span>Chapter Settings</span>
          </SidebarLink>
          
          {showBilling && (
            <SidebarLink href={`/${chapterSlug}/admin/billing`}>
              <CreditCard size={18} className="flex-shrink-0" />
              <span>Billing</span>
            </SidebarLink>
          )}
          {/* The header has no room for these on a phone */}
          <div className="lg:hidden pt-4 space-y-1">
            <SidebarLink href={`/${chapterSlug}`} exactMatch>Public Website</SidebarLink>
            <SidebarLink href={`/${chapterSlug}/portal`} exactMatch>Member Portal</SidebarLink>
          </div>
      </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b bg-card">
          <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <MobileSidebarToggle chapterSlug={chapterSlug} />
              <Link href={`/${chapterSlug}/admin`} className="flex lg:hidden">
                <Logo className="text-xl" />
              </Link>
              <span className="hidden truncate font-bold lg:block">{chapter.name}</span>
            </div>
            <div className="flex shrink-0 items-center gap-6 text-sm font-semibold">
              <Link href={`/${chapterSlug}`} className="hidden lg:block underline-offset-4 hover:underline">
                Public Website
              </Link>
              <Link href={`/${chapterSlug}/portal`} className="hidden lg:block underline-offset-4 hover:underline">
                Member Portal
              </Link>
              <UserDropdown user={user} chapterSlug={chapterSlug} />
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-24">
          <div className="space-y-6 max-w-5xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
