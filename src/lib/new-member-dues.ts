import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/change-history";
import { financeService } from "@/lib/services/finance-service";

export const NEW_MEMBER_DUES_DAYS = 30;

/** The plans marked "Apply to New Members", to show an officer before they add someone */
export async function getNewMemberPlanNames(chapterId: string): Promise<string[]> {
  const plans = await prisma.duesPlan.findMany({
    where: { chapterId, isActive: true, applyToNewMembers: true },
    select: { name: true },
    orderBy: { name: "asc" },
  });
  return plans.map(({ name }) => name);
}

function newMemberDueDate() {
  const dueDate = new Date();
  dueDate.setUTCDate(dueDate.getUTCDate() + NEW_MEMBER_DUES_DAYS);
  dueDate.setUTCHours(12, 0, 0, 0); // Midday, so every US time zone shows the same day
  return dueDate;
}

/**
 * The same for people an officer adds to the member list. Returns false if any
 * dues could not be given, so the officer can be told.
 */
export async function giveNewMemberDuesToMany(
  chapterId: string,
  userIds: string[],
  actor: Actor
): Promise<boolean> {
  try {
    const plans = await prisma.duesPlan.findMany({
      where: { chapterId, isActive: true, applyToNewMembers: true },
      select: {
        id: true,
        amount: true,
        duesPayments: { where: { userId: { in: userIds } }, select: { userId: true } },
      },
    });
    const dueDate = newMemberDueDate();
    for (const { id, amount, duesPayments } of plans) {
      const alreadyHave = new Set(duesPayments.map(({ userId }) => userId));
      const toGive = userIds.filter((userId) => !alreadyHave.has(userId));
      if (toGive.length > 0) {
        await financeService.assignDues({ duesPlanId: id, chapterId, userIds: toGive, amount, dueDate }, actor);
      }
    }
    return true;
  } catch (error) {
    console.error("Could not give new people their dues:", error);
    return false;
  }
}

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
    const dueDate = newMemberDueDate();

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
