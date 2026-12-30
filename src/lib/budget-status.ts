import type { BudgetStatus } from "@/generated/prisma";

export const budgetStatusLabels: Record<BudgetStatus, string> = {
  PLANNING: "Planning",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};
