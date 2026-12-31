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
export async function deleteAccount(userId: string): Promise<{ problem?: string }> {
  const { name, email, memberships } = await prisma.user.findUniqueOrThrow({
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

  // Stored files can't be part of the transaction. Going first means a failure
  // here can never leave files behind that nobody can find.
  const emptyChapterIds = emptyChapters.map(({ id }) => id);
  const gone = { OR: [{ userId }, { chapterId: { in: emptyChapterIds } }] };
  const [profiles, files] = await Promise.all([
    prisma.profile.findMany({ where: gone, select: { profileImage: true } }),
    prisma.file.findMany({
      where: { chapterId: { in: emptyChapterIds }, size: { gt: 0 } },
      select: { path: true },
    }),
  ]);
  const keys = [
    ...profiles.flatMap(({ profileImage }) => profileImageKey(profileImage) ?? []),
    ...files.map(({ path }) => path),
  ];
  for (let i = 0; i < keys.length; i += 20) {
    await Promise.all(keys.slice(i, i + 20).map((key) => deleteObject(key)));
  }

  await prisma.$transaction([
    prisma.profile.deleteMany({ where: gone }),
    prisma.messageLog.deleteMany({
      where: { OR: [{ chapterId: { in: emptyChapterIds } }, ...(email ? [{ recipient: email }] : [])] },
    }),
    prisma.chapter.deleteMany({ where: { id: { in: emptyChapterIds } } }),
    prisma.membership.deleteMany({ where: { userId } }),
    prisma.eventRSVP.deleteMany({ where: { userId } }),
    // The tickets they got for guests keep the guests' names
    ...(name ? [prisma.eventTicket.updateMany({ where: { attendeeName: name, order: { userId } }, data: { attendeeName: DELETED } })] : []),
    prisma.eventOrder.updateMany({ where: { userId }, data: { buyerName: DELETED, buyerEmail: null } }),
    prisma.pushDevice.deleteMany({ where: { userId } }),
    prisma.account.deleteMany({ where: { userId } }),
    prisma.session.deleteMany({ where: { userId } }),
    prisma.feedbackRequest.deleteMany({ where: { OR: [{ userId }, ...(email ? [{ email }] : [])] } }),
    prisma.invite.deleteMany({ where: { OR: [{ acceptedById: userId }, ...(email ? [{ email }] : [])] } }),
    // These entries hold a copy of the profile
    prisma.auditLog.updateMany({
      where: { userId, action: "PROFILE_UPDATED" },
      data: { metadata: Prisma.DbNull },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { name: DELETED, email: null, emailVerified: null, image: null, password: null },
    }),
  ]);
  return {};
}
