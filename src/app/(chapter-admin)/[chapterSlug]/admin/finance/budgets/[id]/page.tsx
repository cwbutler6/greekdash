import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireChapterAdmin } from "@/lib/auth";
import { budgetStatusLabels } from "@/lib/budget-status";
import { expenseStatusLabels } from "@/lib/expense-status";
import { financeService } from "@/lib/services/finance-service";
import { formatCurrency, formatDay } from "@/lib/utils/format";

export default async function BudgetPage({
  params,
}: {
  params: Promise<{ chapterSlug: string; id: string }>;
}) {
  const { chapterSlug, id } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const budget = await financeService.getBudget(id, chapter.id);
  if (!budget) notFound();

  const financeUrl = `/${chapterSlug}/admin/finance`;
  const total = (...statuses: string[]) =>
    budget.expenses.filter((e) => statuses.includes(e.status)).reduce((sum, e) => sum + e.amount, 0);
  const paid = total("PAID");
  const waiting = total("PENDING", "APPROVED");
  const left = budget.amount - paid;
  const figures: [string, string][] = [
    ["Budget", formatCurrency(budget.amount)],
    ["Paid", formatCurrency(paid)],
    ["Not paid yet", formatCurrency(waiting)],
    [left < 0 ? "Over budget by" : "Left after what's paid", formatCurrency(Math.abs(left))],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={budget.name}
        description={`${formatDay(budget.startDate)} to ${formatDay(budget.endDate)} · ${budgetStatusLabels[budget.status]}`}
      >
        <Button asChild variant="outline">
          <Link href={`${financeUrl}/budgets`}>All budgets</Link>
        </Button>
        <Button asChild>
          <Link href={`${financeUrl}/budgets/${budget.id}/edit`}>Edit</Link>
        </Button>
      </PageHeader>
      {budget.description && <p className="max-w-2xl whitespace-pre-line break-words text-sm">{budget.description}</p>}
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {figures.map(([label, value]) => (
          <Card key={label}>
            <CardContent className="pt-6">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-bold">{value}</dd>
            </CardContent>
          </Card>
        ))}
      </dl>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Expenses in this budget</CardTitle>
        </CardHeader>
        <CardContent>
          {budget.expenses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              None yet. Pick this budget when you{" "}
              <Link href={`${financeUrl}/expenses/new`} className="underline">
                submit an expense
              </Link>
              .
            </p>
          ) : (
            <Table stackOnPhone>
              <TableHeader>
                <TableRow>
                  <TableHead>Expense</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {budget.expenses.map((expense) => (
                  <TableRow key={expense.id}>
                    <TableCell className="font-medium">
                      <Link href={`${financeUrl}/expenses/${expense.id}`} className="underline">
                        {expense.title}
                      </Link>
                    </TableCell>
                    <TableCell data-label="Status">{expenseStatusLabels[expense.status]}</TableCell>
                    <TableCell data-label="Amount" className="text-right">
                      {formatCurrency(expense.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
