import { prisma } from "@/lib/db";
import { financeService } from "@/lib/services/finance-service";

export const NEW_MEMBER_DUES_DAYS = 30;

/**
 * Gives someone who just joined every active dues plan marked "Apply to New
 * Members". Plans they already have are skipped, so approving a person twice,
 * or taking back a former member, never bills them again. Problems are logged
 * rather than thrown: the person has already joined by this point.
 */
export async function giveNewMemberDues(chapterId: string, userId: string) {
  try {
    const plans = await prisma.duesPlan.findMany({
      where: {
        chapterId,
        isActive: true,
        applyToNewMembers: true,
        duesPayments: { none: { userId } },
      },
      select: { id: true, amount: true },
    });
    const dueDate = new Date();
    dueDate.setUTCDate(dueDate.getUTCDate() + NEW_MEMBER_DUES_DAYS);
    dueDate.setUTCHours(12, 0, 0, 0); // Midday, so every US time zone shows the same day

    for (const plan of plans) {
      await financeService.assignDues({
        duesPlanId: plan.id,
        chapterId,
        userIds: [userId],
        amount: plan.amount,
        dueDate,
      }, { system: "GreekDash" });
    }
  } catch (error) {
    console.error("Could not give a new member their dues:", error);
  }
}
