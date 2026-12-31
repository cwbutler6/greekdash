import { canPayOnline } from "@/lib/stripe-connect";
import { recordReturningPayment } from "@/lib/dues-checkout";
import { requireChapterAccess } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MemberDuesPayments } from '@/components/finances/dues/member-dues-payments';
import { DuesStatusLabel } from '@/components/ui/dues-status';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { formatCurrency, formatDate } from '@/lib/utils';

// Since the payment-history component seems to be missing a type declaration file,
// we'll define the PaymentRecord type here directly
interface PaymentRecord {
  id: string;
  amount: number;
  dueDate: Date;
  paidAt: Date | null;
  status: 'PAID' | 'WAIVED';
  stripePaymentId: string | null;
  notes: string | null;
  duesPlan: {
    id: string;
    name: string;
    description: string | null;
  } | null;
};

// Create a PaymentHistory component here since the import is failing
function PaymentHistory({ payments }: { payments: PaymentRecord[] }) {
  return (
    <div className="rounded-md border">
      <Table stackOnPhone>
        <TableHeader>
          <TableRow>
            <TableHead>Plan</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Date</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="p-4 text-center text-muted-foreground">
                No payment history available
              </TableCell>
            </TableRow>
          ) : (
            payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-medium">{payment.duesPlan?.name || 'Manual Payment'}</TableCell>
                <TableCell data-label="Amount">{formatCurrency(payment.amount)}</TableCell>
                <TableCell data-label="Status"><DuesStatusLabel status={payment.status} /></TableCell>
                <TableCell data-label="Date">{payment.paidAt ? formatDate(payment.paidAt) : 'N/A'}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export default async function MemberDuesPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterSlug: string }>;
  searchParams: Promise<{ payment?: string; dues?: string }>;
}) {
  const { chapterSlug } = await params;
  const { payment: paymentResult, dues: paidDuesId } = await searchParams;
  
  // Server-side auth check
  const { membership, user } = await requireChapterAccess(chapterSlug);
  if (!membership) redirect('/login');

  // Get chapter
  const chapter = await prisma.chapter.findUnique({
    where: { slug: chapterSlug },
  });

  if (!chapter) redirect('/login');

  // Back from paying: don't make them wait for Stripe's message to see it
  const justPaid = paymentResult === 'success' && typeof paidDuesId === 'string';
  if (justPaid) {
    await recordReturningPayment(paidDuesId, chapter.id, user.id).catch((error) =>
      console.error('Could not check a returning payment:', error)
    );
  }

  // Fetch outstanding dues
  const outstandingDues = await prisma.duesPayment.findMany({
    where: {
      chapter: { slug: chapterSlug },
      userId: user.id,
      status: { in: ['PENDING', 'OVERDUE'] },
    },
    select: {
      id: true,
      amount: true,
      dueDate: true,
      paidAt: true,
      status: true,
      stripePaymentIntentId: true,  // Changed from stripePaymentId
      stripeCheckoutUrl: true,      // This field exists, stripeInvoiceId does not
      createdAt: true,
      updatedAt: true,
      notes: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      duesPlan: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },
    },
    orderBy: { dueDate: 'asc' },
  });

  // Fetch payment history
  const paymentHistory = await prisma.duesPayment.findMany({
    where: {
      userId: user.id,
      chapterId: chapter.id,
      status: { in: ['PAID', 'WAIVED'] }
    },
    include: {
      duesPlan: true
    },
    orderBy: {
      paidAt: 'desc'
    }
  });

  // Check if chapter has payment enabled
  const hasPaymentEnabled = canPayOnline(chapter);
  const stillClearing = justPaid && outstandingDues.some((due) => due.id === paidDuesId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Chapter Dues</h1>
        <p className="text-muted-foreground">
          {hasPaymentEnabled ? "View and pay your chapter dues" : "View your chapter dues"}
        </p>
      </div>

      {justPaid && (
        <Alert>
          <AlertTitle>Thank you</AlertTitle>
          <AlertDescription>
            {stillClearing
              ? "Your payment is being processed. Card payments show here in a minute or two, and bank payments can take a few days. You don't need to pay again."
              : "Your payment went through. You can see it under Payment History."}
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="dues">
        <TabsList>
          <TabsTrigger value="dues">Outstanding Dues</TabsTrigger>
          <TabsTrigger value="history">Payment History</TabsTrigger>
        </TabsList>
        
        <TabsContent value="dues" className="mt-6">
          <MemberDuesPayments
            dues={outstandingDues}
            hasPaymentEnabled={hasPaymentEnabled} 
          />
        </TabsContent>
        
        <TabsContent value="history" className="mt-6">
          <PaymentHistory 
            payments={paymentHistory.map(payment => ({
              id: payment.id,
              amount: payment.amount,
              dueDate: payment.dueDate,
              paidAt: payment.paidAt,
              status: payment.status as 'PAID' | 'WAIVED',
              stripePaymentId: payment.stripePaymentIntentId,
              notes: payment.notes,
              duesPlan: payment.duesPlan ? {
                id: payment.duesPlan.id,
                name: payment.duesPlan.name,
                description: payment.duesPlan.description
              } : null
            }))} 
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
