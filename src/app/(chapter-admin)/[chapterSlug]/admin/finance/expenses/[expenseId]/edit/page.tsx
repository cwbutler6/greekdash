import { notFound } from "next/navigation";
import { ExpenseForm } from "@/components/finance/expenses/ExpenseForm";
import { PageHeader } from "@/components/ui/page-header";
import { requireChapterAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function EditExpensePage({
  params,
}: {
  params: Promise<{ chapterSlug: string; expenseId: string }>;
}) {
  const { chapterSlug, expenseId } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const [expense, budgets] = await Promise.all([
    prisma.expense.findFirst({
      where: { id: expenseId, chapterId: chapter.id },
      select: { id: true, title: true, description: true, amount: true, receiptUrl: true, budgetId: true },
    }),
    prisma.budget.findMany({
      where: { chapterId: chapter.id },
      select: { id: true, name: true },
      orderBy: { startDate: "desc" },
    }),
  ]);
  if (!expense) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title="Edit expense" />
      <ExpenseForm chapterSlug={chapterSlug} budgets={budgets} expense={expense} />
    </div>
  );
}
