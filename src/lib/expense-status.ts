import type { ExpenseStatus } from "@/generated/prisma";

export const expenseStatusLabels: Record<ExpenseStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  DENIED: "Denied",
  PAID: "Paid",
};
