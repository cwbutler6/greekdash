import { notFound } from "next/navigation";
import { BudgetForm } from "@/components/finance/budgets/BudgetForm";
import { PageHeader } from "@/components/ui/page-header";
import { requireChapterAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function EditBudgetPage({
  params,
}: {
  params: Promise<{ chapterSlug: string; id: string }>;
}) {
  const { chapterSlug, id } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const budget = await prisma.budget.findFirst({
    where: { id, chapterId: chapter.id },
    select: { id: true, name: true, description: true, amount: true, startDate: true, endDate: true, status: true },
  });
  if (!budget) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title="Edit budget" />
      <BudgetForm chapterSlug={chapterSlug} budget={budget} />
    </div>
  );
}
