import { BudgetForm } from "@/components/finance/budgets/BudgetForm";
import { PageHeader } from "@/components/ui/page-header";
import { requireChapterAdmin } from "@/lib/auth";

export default async function NewBudgetPage({
  params,
}: {
  params: Promise<{ chapterSlug: string }>;
}) {
  const { chapterSlug } = await params;
  await requireChapterAdmin(chapterSlug);

  return (
    <div className="space-y-6">
      <PageHeader title="New budget" description="Set an amount for a period, then file expenses under it." />
      <BudgetForm chapterSlug={chapterSlug} />
    </div>
  );
}
