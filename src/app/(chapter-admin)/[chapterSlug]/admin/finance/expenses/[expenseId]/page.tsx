import Link from "next/link";
import { notFound } from "next/navigation";
import { ExpensePaidButton } from "@/components/finance/expenses/ExpensePaidButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireChapterAdmin } from "@/lib/auth";
import { financeService } from "@/lib/services/finance-service";
import { formatCurrency, formatDate } from "@/lib/utils/format";

const statusLabels = { PENDING: "Pending", APPROVED: "Approved", DENIED: "Denied", PAID: "Paid" };

export default async function ExpensePage({
  params,
}: {
  params: Promise<{ chapterSlug: string; expenseId: string }>;
}) {
  const { chapterSlug, expenseId } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const expense = await financeService.getExpense(expenseId, chapter.id);
  if (!expense) notFound();

  const listUrl = `/${chapterSlug}/admin/finance/expenses`;
  const rows: [string, React.ReactNode][] = [
    ["Amount", formatCurrency(expense.amount)],
    ["Status", statusLabels[expense.status]],
    ["Submitted by", `${expense.submittedBy.name || expense.submittedBy.email} on ${formatDate(expense.submittedAt)}`],
    ["Budget", expense.budget?.name || "None"],
    ["Details", expense.description || "None"],
    [
      "Receipt",
      expense.receiptUrl && /^https?:\/\//i.test(expense.receiptUrl) ? (
        <a key="receipt" href={expense.receiptUrl} target="_blank" rel="noopener noreferrer" className="underline">
          Open receipt
        </a>
      ) : (
        "None"
      ),
    ],
  ];
  if (expense.approvedBy && expense.approvedAt) {
    rows.splice(2, 0, ["Reviewed by", `${expense.approvedBy.name || expense.approvedBy.email} on ${formatDate(expense.approvedAt)}`]);
  }

  if (expense.paidAt) {
    rows.splice(2, 0, ["Paid on", formatDate(expense.paidAt)]);
  }

  return (
    <div className="space-y-6">
      <PageHeader title={expense.title}>
        <Button asChild variant="outline">
          <Link href={listUrl}>All expenses</Link>
        </Button>
        <ExpensePaidButton chapterSlug={chapterSlug} expense={expense} />
        <Button asChild>
          <Link href={`${listUrl}/${expense.id}/edit`}>Edit</Link>
        </Button>
      </PageHeader>
      <Card className="max-w-2xl">
        <CardContent className="pt-6">
          <dl className="space-y-3">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-3 gap-4 text-sm">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="col-span-2 whitespace-pre-line break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
