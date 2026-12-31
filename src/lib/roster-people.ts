import { randomUUID } from 'crypto';
import { prisma } from '@/lib/db';
import { MembershipRole, Prisma } from '@/generated/prisma';
import { type KnownMember, type RosterPerson, type SheetRow, reviewRows } from '@/lib/member-import';
import { type Db, hasAccount, memberEmail } from '@/lib/roster';
import { giveNewMemberDuesToMany } from '@/lib/new-member-dues';

export async function getKnownMembers(db: Db, chapterId: string): Promise<KnownMember[]> {
  const memberships = await (db as Prisma.TransactionClient).membership.findMany({
    where: { chapterId },
    select: {
      role: true,
      isActive: true,
      user: { select: { name: true, email: true, contactEmail: true, rosterChapterId: true } },
    },
  });
  return memberships.map(({ role, isActive, user }) => ({
    name: user.name,
    email: memberEmail(user),
    hasAccount: hasAccount(user),
    isPending: role === MembershipRole.PENDING_MEMBER,
    isActive,
  }));
}

/**
 * Puts people on a chapter's member list. Sends no email to anyone. Every row is
 * checked again here, one import at a time, so a double click or two officers
 * working at once can't add the same person twice.
 */
export async function addPeople(
  chapterId: string,
  rows: (SheetRow & { allowSameName?: boolean })[],
  options: { giveDues: boolean; actorId: string }
) {
  const { reviewed, userIds, membershipIds } = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Chapter" WHERE "id" = ${chapterId} FOR UPDATE`;
      const reviewed = reviewRows(rows, await getKnownMembers(tx, chapterId));
      const people = reviewed.flatMap(({ status, person }, i) =>
        person && (status === 'add' || (status === 'check' && rows[i].allowSameName)) ? [person] : []
      );

      // Someone removed earlier who still has dues on record gets that record back
      const removed = await tx.user.findMany({
        where: {
          rosterChapterId: chapterId,
          memberships: { none: {} },
          contactEmail: { in: people.flatMap(({ email }) => email ?? []) },
        },
        select: { id: true, contactEmail: true },
      });
      const removedIds = new Map(removed.map((user) => [user.contactEmail, user.id]));

      const added = people.map((person) => {
        const oldId = person.email ? removedIds.get(person.email) : undefined;
        return { person, isBack: Boolean(oldId), userId: oldId ?? randomUUID(), membershipId: randomUUID() };
      });
      await tx.user.createMany({
        data: added
          .filter(({ isBack }) => !isBack)
          .map(({ person, userId }) => ({
            id: userId,
            name: person.name,
            contactEmail: person.email,
            rosterChapterId: chapterId,
          })),
      });
      for (const { person, userId, isBack } of added) {
        if (isBack) await tx.user.update({ where: { id: userId }, data: { name: person.name } });
      }
      await tx.membership.createMany({
        data: added.map(({ userId, membershipId }) => ({
          id: membershipId,
          userId,
          chapterId,
          role: MembershipRole.MEMBER,
        })),
      });
      await tx.profile.createMany({
        data: added
          .filter(({ person }) => hasDetails(person))
          .map(({ person, userId, membershipId }) => ({ ...detailsOf(person), userId, membershipId, chapterId })),
      });
      return {
        reviewed,
        userIds: added.map(({ userId }) => userId),
        membershipIds: added.map(({ membershipId }) => membershipId),
      };
    },
    { timeout: 30_000, maxWait: 10_000 }
  );

  const duesGiven = !options.giveDues || (await giveNewMemberDuesToMany(chapterId, userIds, { userId: options.actorId }));
  return { reviewed, membershipIds, addedCount: userIds.length, duesGiven };
}

export function detailsOf({ phone, gradYear, major, lineName }: RosterPerson) {
  return { phone, gradYear, major, lineName };
}

export function hasDetails(person: RosterPerson) {
  return Object.values(detailsOf(person)).some((value) => value !== null);
}
