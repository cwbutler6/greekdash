import { Prisma } from "@/generated/prisma";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/server";
import { removeProfileImage } from "@/lib/supabase/server/uploadProfileImage";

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
  const { name, email, memberships, profiles } = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      profiles: { select: { id: true, profileImage: true } },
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
  for (const { id, profileImage } of profiles) {
    if (profileImage) await removeProfileImage(id);
  }
  const emptyChapterIds = emptyChapters.map(({ id }) => id);
  const files = await prisma.file.findMany({
    where: { chapterId: { in: emptyChapterIds }, size: { gt: 0 } },
    select: { path: true },
  });
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await supabaseAdmin.storage
      .from("chapter-files")
      .remove(files.slice(i, i + 100).map(({ path }) => path));
    if (error) throw error;
  }

  await prisma.$transaction([
    prisma.profile.deleteMany({ where: { OR: [{ userId }, { chapterId: { in: emptyChapterIds } }] } }),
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
