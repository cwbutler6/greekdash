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
import { DuesEmailSettings } from '@/components/finances/dues/dues-email-settings';
import { AssignDuesDialog } from '@/components/finances/dues/assign-dues-dialog';
import { OnlineDuesCard } from '@/components/finances/dues/online-dues-card';

export default async function DuesPage({
  params,
}: {
  params: Promise<{ chapterSlug: string }>;
}) {
  const { chapterSlug } = await params;
  
  // Server-side auth check
  const { chapter, membership } = await requireChapterAdmin(chapterSlug);
  if (!chapter) redirect('/login');

  // Fetch dues plans
  const duesPlans = await prisma.duesPlan.findMany({
    where: {
      chapter: { slug: chapterSlug },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Fetch all dues payments
  const duesPayments = await prisma.duesPayment.findMany({
    where: {
      chapter: { slug: chapterSlug },
    },
    include: {
      user: true,
      duesPlan: true,
    },
    orderBy: { dueDate: 'desc' },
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

      <Tabs defaultValue="plans">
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
        </TabsContent>
      </Tabs>
    </div>
  );
}