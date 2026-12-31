import { ONLINE_DUES_ENABLED } from "@/lib/online-dues-flag";
import { canPayOnline, refreshStripeStatus } from "@/lib/stripe-connect";
import { requireChapterAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { DuesPlansTable } from '@/components/finances/dues/dues-plans-table';
import { DuesPaymentTable } from '@/components/finances/dues/dues-payment-table';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CreateDuesPlanDialog } from '@/components/finances/dues/create-dues-plan-dialog';
import { Pagination } from '@/components/ui/pagination';
import { DuesEmailSettings } from '@/components/finances/dues/dues-email-settings';
import { AssignDuesDialog } from '@/components/finances/dues/assign-dues-dialog';
import { OnlineDuesCard } from '@/components/finances/dues/online-dues-card';

const PAGE_SIZE = 50;

export default async function DuesPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterSlug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { chapterSlug } = await params;
  
  // Server-side auth check
  const { chapter, membership } = await requireChapterAdmin(chapterSlug);
  if (!chapter) redirect('/login');

  const { page: pageParam } = await searchParams;
  const [duesPlans, totalPayments] = await Promise.all([
    prisma.duesPlan.findMany({
      where: { chapterId: chapter.id },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.duesPayment.count({ where: { chapterId: chapter.id } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalPayments / PAGE_SIZE));
  const page = Math.max(1, Math.min(totalPages, parseInt(String(pageParam), 10) || 1));
  const duesPayments = await prisma.duesPayment.findMany({
    where: { chapterId: chapter.id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      duesPlan: { select: { id: true, name: true } },
    },
    // Many dues share a due date, so the id keeps each one on a single page
    orderBy: [{ dueDate: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  // The owner comes back here from Stripe, so ask whether setup is finished
  if (ONLINE_DUES_ENABLED && chapter.stripeConnectAccountId && !chapter.stripeConnectReady) {
    chapter.stripeConnectReady = await refreshStripeStatus(chapter).catch((error) => {
      console.error('Could not check the Stripe account:', error);
      return false;
    });
  }
  const hasPaymentEnabled = canPayOnline(chapter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dues Management</h1>
          <p className="text-muted-foreground">
            Create and manage dues plans for your chapter
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CreateDuesPlanDialog>
            <Button>
              <PlusCircle className="h-4 w-4 mr-2" />
              New Dues Plan
            </Button>
          </CreateDuesPlanDialog>
          
          {duesPlans.length > 0 && (
            <AssignDuesDialog duesPlans={duesPlans}>
              <Button variant="outline">
                Assign Dues to Members
              </Button>
            </AssignDuesDialog>
          )}
        </div>
      </div>

      {ONLINE_DUES_ENABLED && (
        <OnlineDuesCard
          chapterSlug={chapterSlug}
          state={!chapter.stripeConnectAccountId ? 'off' : chapter.stripeConnectReady ? 'ready' : 'unfinished'}
          isOwner={membership.role === 'OWNER'}
        />
      )}
      <DuesEmailSettings
        remindersEnabled={chapter.duesRemindersEnabled}
        receiptsEnabled={chapter.duesReceiptsEnabled}
        remindersAvailable={Boolean(process.env.CRON_SECRET)}
      />

      <Tabs defaultValue={pageParam ? 'payments' : 'plans'}>
        <TabsList>
          <TabsTrigger value="plans">Dues Plans</TabsTrigger>
          <TabsTrigger value="payments">All Payments</TabsTrigger>
        </TabsList>
        
        <TabsContent value="plans" className="mt-6">
          <DuesPlansTable plans={duesPlans} />
        </TabsContent>
        
        <TabsContent value="payments" className="mt-6">
          <DuesPaymentTable 
            payments={duesPayments}
            hasPaymentEnabled={hasPaymentEnabled} 
            receiptsEnabled={chapter.duesReceiptsEnabled}
          />
          {totalPages > 1 && (
            <div className="mt-4">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                baseUrl={`/${chapterSlug}/admin/finance/dues`}
              />
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}