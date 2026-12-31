import { Prisma } from "@/generated/prisma";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { profileImageKey } from "@/lib/profile-images";
import { deleteObject } from "@/lib/storage";

const DELETED = "Deleted member";

/**
 * Deletes a person's account, or says why it can't be deleted yet.
 *
 * Their name, contact details, profile, RSVPs and ways to sign in are erased.
 * An empty "Deleted member" stays so the chapter keeps its money records, files
 * and events. A chapter where nobody else has an account is
 * deleted too, since nobody could open it.
 */
export function deleteAccount(userId: string): Promise<{ problem?: string }> {
  // Stored files are deleted along the way, which can take longer than the usual 5 seconds
  return prisma.$transaction((tx) => deleteInTurn(tx, userId), { timeout: 60_000 });
}

async function deleteInTurn(tx: Prisma.TransactionClient, userId: string): Promise<{ problem?: string }> {
  // Role changes take the same lock. Without it, two owners leaving at once could each count on the other.
  await tx.$queryRaw`
    SELECT "Chapter"."id" FROM "Chapter"
    JOIN "Membership" ON "Membership"."chapterId" = "Chapter"."id"
    WHERE "Membership"."userId" = ${userId}
    ORDER BY "Chapter"."id" FOR UPDATE OF "Chapter"`;

  const { name, email, memberships } = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      memberships: {
        where: ACTIVE_MEMBER,
        select: {
          chapter: {
            select: {
              id: true,
              name: true,
              subscription: { select: { stripeSubscriptionId: true, status: true } },
              memberships: { where: { ...ACTIVE_MEMBER, NOT: { userId }, user: { rosterChapterId: null } }, select: { role: true } },
            },
          },
        },
      },
    },
  });
  const chapters = memberships.map(({ chapter }) => chapter);

  const needsOwner = chapters.find(
    ({ memberships: others }) => others.length > 0 && !others.some(({ role }) => role === "OWNER")
  );
  if (needsOwner) {
    return { problem: `${needsOwner.name} needs an owner. Make someone else an owner on the website first.` };
  }

  const emptyChapters = chapters.filter(({ memberships: others }) => others.length === 0);
  const stillPaying = emptyChapters.find(
    ({ subscription }) => subscription?.stripeSubscriptionId && subscription.status !== "CANCELED"
  );
  if (stillPaying) {
    return { problem: `${stillPaying.name} has a paid plan. Cancel it on the website first.` };
  }

  // Deleted files can't be brought back if a later step fails. Going first means
  // a failure can never leave files behind that nobody can find.
  const emptyChapterIds = emptyChapters.map(({ id }) => id);
  const gone = { OR: [{ userId }, { chapterId: { in: emptyChapterIds } }] };
  const profiles = await tx.profile.findMany({ where: gone, select: { profileImage: true } });
  const files = await tx.file.findMany({
    where: { chapterId: { in: emptyChapterIds }, size: { gt: 0 } },
    select: { path: true },
  });
  const keys = [
    ...profiles.flatMap(({ profileImage }) => profileImageKey(profileImage) ?? []),
    ...files.map(({ path }) => path),
  ];
  for (let i = 0; i < keys.length; i += 20) {
    await Promise.all(keys.slice(i, i + 20).map((key) => deleteObject(key)));
  }

  await tx.profile.deleteMany({ where: gone });
  await tx.messageLog.deleteMany({
    where: { OR: [{ chapterId: { in: emptyChapterIds } }, ...(email ? [{ recipient: email }] : [])] },
  });
  await tx.chapter.deleteMany({ where: { id: { in: emptyChapterIds } } });
  await tx.membership.deleteMany({ where: { userId } });
  await tx.eventRSVP.deleteMany({ where: { userId } });
  // The tickets they got for guests keep the guests' names
  if (name) {
    await tx.eventTicket.updateMany({ where: { attendeeName: name, order: { userId } }, data: { attendeeName: DELETED } });
  }
  await tx.eventOrder.updateMany({ where: { userId }, data: { buyerName: DELETED, buyerEmail: null } });
  await tx.pushDevice.deleteMany({ where: { userId } });
  await tx.account.deleteMany({ where: { userId } });
  await tx.session.deleteMany({ where: { userId } });
  await tx.feedbackRequest.deleteMany({ where: { OR: [{ userId }, ...(email ? [{ email }] : [])] } });
  // A link to reset the password would otherwise work on a new account with this email
  if (email) await tx.verificationToken.deleteMany({ where: { identifier: email } });
  await tx.invite.deleteMany({ where: { OR: [{ acceptedById: userId }, ...(email ? [{ email }] : [])] } });
  // These entries hold a copy of the profile
  await tx.auditLog.updateMany({
    where: { userId, action: "PROFILE_UPDATED" },
    data: { metadata: Prisma.DbNull },
  });
  await tx.user.update({
    where: { id: userId },
    data: { name: DELETED, email: null, emailVerified: null, image: null, password: null },
  });
  return {};
}
