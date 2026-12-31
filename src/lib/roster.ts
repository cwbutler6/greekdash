import type { MembershipRole, Prisma } from '@/generated/prisma';
import type { prisma } from '@/lib/db';

/** The database, inside a transaction or not */
export type Db = typeof prisma | Prisma.TransactionClient;

/**
 * People an officer added who have no account yet.
 *
 * Each one is an ordinary User with an ordinary Membership, so dues and member
 * lists treat them like anybody else. What sets them apart is rosterChapterId.
 * Their email and password are always empty, so nobody can sign in as them, and
 * what the officer typed is in contactEmail. The row belongs to one chapter: the
 * same person on two chapters' lists is two rows, and neither chapter learns of
 * the other. Joining goes through linkRosterPerson.
 */

/** False for people an officer added who haven't signed up */
export function hasAccount(user: { rosterChapterId?: string | null }): boolean {
  return !user.rosterChapterId;
}

/** Where to reach someone. Can be empty: an officer may not know the address. */
export function memberEmail(user: { email?: string | null; contactEmail?: string | null }): string | null {
  return user.email ?? user.contactEmail ?? null;
}

/** Columns that point at a member. linkRosterPerson moves these when the person joins. */
export const MOVED_WITH_PERSON = [
  'Membership.userId',
  'Profile.userId',
  'DuesPayment.userId',
  'DuesPlanAssignment.userId',
];

/**
 * Finds the person on a chapter's list with this email. A removed person has no
 * membership, but can still have dues on record.
 */
export async function findRosterPerson(
  db: Db,
  chapterId: string,
  email: string | null | undefined
) {
  if (!email) return null;
  return (db as Prisma.TransactionClient).user.findFirst({
    where: { rosterChapterId: chapterId, contactEmail: email.trim().toLowerCase() },
    select: { id: true, name: true, memberships: { select: { id: true, isActive: true } } },
  });
}

/** The person was linked, edited or removed by someone else a moment ago */
export class RosterPersonGoneError extends Error {
  constructor() {
    super('That person is no longer on your list. Refresh the page and try again.');
  }
}

/**
 * Turns someone on the list into the real account they joined with: moves their
 * membership, profile and dues across, then deletes the stand-in. Dues keep their
 * ids, so payments and history stay attached. Run it inside a transaction.
 *
 * `newRole` is used when the account isn't in the chapter yet. Otherwise the
 * account keeps the role it has. `repeatedPlans` names the dues plans both had,
 * for an officer to check. Nothing is deleted to settle those.
 */
export async function linkRosterPerson(
  tx: Prisma.TransactionClient,
  link: { rosterUserId: string; userId: string; chapterId: string; newRole: MembershipRole }
) {
  const { rosterUserId, userId, chapterId, newRole } = link;

  // Holds off anyone adding dues to this person until the move is done
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${rosterUserId} FOR UPDATE`;
  const person = await tx.user.findFirst({
    where: { id: rosterUserId, rosterChapterId: chapterId },
    select: { name: true, memberships: { where: { chapterId }, include: { profile: true } } },
  });
  if (!person || rosterUserId === userId) throw new RosterPersonGoneError();

  const listed = person.memberships[0];
  let membership = await tx.membership.findUnique({
    where: { userId_chapterId: { userId, chapterId } },
    include: { profile: true },
  });

  if (!membership && listed) {
    if (listed.profile) {
      await tx.profile.update({ where: { id: listed.profile.id }, data: { userId } });
    }
    membership = await tx.membership.update({
      where: { id: listed.id },
      data: { userId, role: newRole },
      include: { profile: true },
    });
  } else if (!membership) {
    membership = await tx.membership.create({
      data: { userId, chapterId, role: newRole },
      include: { profile: true },
    });
  } else if (listed) {
    const { profile } = membership;
    if (listed.profile && profile) {
      // What the person wrote about themselves wins over what an officer typed
      await tx.profile.update({
        where: { id: profile.id },
        data: {
          phone: profile.phone || listed.profile.phone,
          major: profile.major || listed.profile.major,
          gradYear: profile.gradYear ?? listed.profile.gradYear,
          lineName: profile.lineName || listed.profile.lineName,
        },
      });
    } else if (listed.profile) {
      await tx.profile.update({
        where: { id: listed.profile.id },
        data: { userId, membershipId: membership.id },
      });
    }
    await tx.membership.delete({ where: { id: listed.id } });
    if (listed.createdAt < membership.createdAt) {
      await tx.membership.update({ where: { id: membership.id }, data: { createdAt: listed.createdAt } });
    }
  }

  const repeated = await tx.duesPlan.findMany({
    where: {
      chapterId,
      AND: [{ duesPayments: { some: { userId } } }, { duesPayments: { some: { userId: rosterUserId } } }],
    },
    select: { name: true },
  });

  // A plan is given to a person once, so drop the stand-in's copy of any they share
  const given = await tx.duesPlanAssignment.findMany({
    where: { userId, chapterId },
    select: { duesPlanId: true },
  });
  await tx.duesPlanAssignment.deleteMany({
    where: { userId: rosterUserId, duesPlanId: { in: given.map((plan) => plan.duesPlanId) } },
  });
  await tx.duesPlanAssignment.updateMany({ where: { userId: rosterUserId }, data: { userId } });
  await tx.duesPayment.updateMany({ where: { userId: rosterUserId }, data: { userId } });
  await tx.user.delete({ where: { id: rosterUserId } });

  return {
    membership,
    listedName: person.name,
    wasOnList: Boolean(listed),
    repeatedPlans: repeated.map((plan) => plan.name),
  };
}
