import { ExpenseForm } from "@/components/finance/expenses/ExpenseForm";
import { PageHeader } from "@/components/ui/page-header";
import { requireChapterAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function NewExpensePage({
  params,
}: {
  params: Promise<{ chapterSlug: string }>;
}) {
  const { chapterSlug } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const budgets = await prisma.budget.findMany({
    where: { chapterId: chapter.id },
    select: { id: true, name: true },
    orderBy: { startDate: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Submit an expense" description="It starts as pending until an admin approves it." />
      <ExpenseForm chapterSlug={chapterSlug} budgets={budgets} />
    </div>
  );
}
