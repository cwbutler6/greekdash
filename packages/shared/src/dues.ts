import { isPastDue } from "./dues-dates";

export type DuesStatus = "PENDING" | "PAID" | "OVERDUE" | "WAIVED";

export const duesStatusLabels: Record<DuesStatus, string> = {
  PAID: "Paid",
  OVERDUE: "Overdue",
  PENDING: "Not paid",
  WAIVED: "Waived",
};

/** The status to show. Nothing marks an unpaid due as overdue when its day passes. */
export function currentDuesStatus(
  due: { status: DuesStatus; dueDate: Date | string },
  now = new Date()
): DuesStatus {
  return due.status === "PENDING" && isPastDue(due.dueDate, now) ? "OVERDUE" : due.status;
}

export function isOwed({ status }: { status: DuesStatus }): boolean {
  return status === "PENDING" || status === "OVERDUE";
}

export function totalOwed(dues: { status: DuesStatus; amount: number }[]): number {
  const cents = dues.filter(isOwed).reduce((sum, { amount }) => sum + Math.round(amount * 100), 0);
  return cents / 100;
}
