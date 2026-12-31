import { prisma } from '@/lib/db';
import { MembershipRole } from '@/generated/prisma';
import { giveNewMemberDues } from '@/lib/new-member-dues';
import { findRosterPerson, linkRosterPerson } from '@/lib/roster';
import { logAuditEntry } from '@/lib/audit';
import { personName, recordChange } from '@/lib/change-history';

/**
 * Reads who the officer says is asking to join: someone on the member list, or
 * null for nobody. Undefined means they didn't say.
 */
export function readRosterChoice(body: unknown): string | null | undefined {
  const choice = (body as { rosterUserId?: unknown } | null)?.rosterUserId;
  return typeof choice === 'string' || choice === null ? choice : undefined;
}

/**
 * Lets in someone who asked to join. If an officer had already added them to the
 * member list, their record is linked to the account they made. When the officer
 * doesn't say who it is, the email address decides.
 */
export async function approveMember(request: {
  chapterId: string;
  membershipId: string;
  approvedById: string;
  rosterUserId?: string | null;
}) {
  const { chapterId, membershipId, approvedById } = request;

  const { membership, link } = await prisma.$transaction(async (tx) => {
    const membership = await tx.membership.update({
      where: { id: membershipId, chapterId, role: MembershipRole.PENDING_MEMBER },
      data: { role: MembershipRole.MEMBER },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    await recordChange(tx, {
      chapterId,
      actor: { userId: approvedById },
      action: 'role.approved',
      recordId: membershipId,
      summary: `Approved ${personName(membership.user)} to join`,
      changes: [{ field: 'Role', from: 'Pending member', to: 'Member' }],
    });
    const rosterUserId =
      request.rosterUserId === undefined
        ? (await findRosterPerson(tx, chapterId, membership.user.email))?.id
        : request.rosterUserId;
    const link = rosterUserId
      ? await linkRosterPerson(tx, {
          rosterUserId,
          userId: membership.userId,
          chapterId,
          newRole: MembershipRole.MEMBER,
        })
      : null;
    return { membership, link };
  });

  // Officers have already set the dues of anyone on their list
  if (!link?.wasOnList) await giveNewMemberDues(chapterId, membership.userId);

  if (link) {
    await logAuditEntry({
      userId: approvedById,
      chapterId,
      action: 'member.linked',
      targetType: 'membership',
      targetId: membership.id,
      metadata: { targetUserName: membership.user.name, listedName: link.listedName },
    });
  }
  return { membership, linked: Boolean(link), repeatedPlans: link?.repeatedPlans ?? [] };
}
