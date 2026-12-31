import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireChapterAdmin } from "@/lib/auth";
import { Prisma } from "@/generated/prisma";
import { personName } from "@/lib/change-history";
import { prisma } from "@/lib/db";
import { formatCurrency } from "@/lib/utils/format";

const PAGE_SIZE = 50;

// What each row needs loaded to name the person behind it
const people = {
  duesPayment: { select: { user: { select: { name: true, email: true } } } },
  donation: { select: { donorName: true, donorEmail: true, isAnonymous: true } },
  eventOrder: { select: { buyerName: true } },
  expense: { select: { submittedBy: { select: { name: true, email: true } } } },
} satisfies Prisma.TransactionInclude;

/** Null when the ledger never knew, such as for rows whose dues were deleted long ago */
function whoPaid(transaction: Prisma.TransactionGetPayload<{ include: typeof people }>) {
  const { duesPayment, donation, eventOrder, expense } = transaction;
  if (duesPayment) return personName(duesPayment.user);
  if (donation) return donation.isAnonymous ? "Anonymous donor" : donation.donorName || donation.donorEmail || "Unnamed donor";
  if (eventOrder) return eventOrder.buyerName;
  if (expense) return `Chapter, for ${personName(expense.submittedBy)}`;
  return null;
}

export default async function TransactionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterSlug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { chapterSlug } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const total = await prisma.transaction.count({ where: { chapterId: chapter.id } });
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.max(1, Math.min(lastPage, parseInt((await searchParams).page ?? "1", 10) || 1));
  const transactions = await prisma.transaction.findMany({
    where: { chapterId: chapter.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: people,
  });
  const url = `/${chapterSlug}/admin/finance/transactions`;

  return (
    <div className="space-y-6">
      <PageHeader title="Transactions" description="Every dues payment, ticket order, expense and donation recorded for your chapter.">
        <Button asChild variant="outline">
          <Link href={`/${chapterSlug}/admin/history`}>Change history</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/${chapterSlug}/admin/finance`}>Back to finance</Link>
        </Button>
      </PageHeader>
      <Card>
        <CardContent className="pt-6">
          {transactions.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              No transactions yet. They show up here when dues are marked as paid.
            </p>
          ) : (
            <Table stackOnPhone>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Who paid</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((transaction) => {
                  const type = transaction.type.replaceAll("_", " ").toLowerCase();
                  return (
                    <TableRow key={transaction.id}>
                      <TableCell><LocalTime date={transaction.createdAt} show="date" /></TableCell>
                      <TableCell data-label="Description" className="font-medium">{transaction.description || type}</TableCell>
                      <TableCell data-label="Who paid" className="whitespace-normal">{whoPaid(transaction) ?? "Not recorded"}</TableCell>
                      <TableCell data-label="Type" className="capitalize">{type}</TableCell>
                      <TableCell data-label="Amount" className="text-right">{formatCurrency(transaction.amount)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {total > PAGE_SIZE && (
            <div className="mt-4 flex justify-between">
              {page > 1 ? <Link href={`${url}?page=${page - 1}`}>Newer</Link> : <span />}
              {page * PAGE_SIZE < total && <Link href={`${url}?page=${page + 1}`}>Older</Link>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
