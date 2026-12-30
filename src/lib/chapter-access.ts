import { prisma } from "@/lib/db";
import { MembershipRole } from "@/generated/prisma";

export const APPROVED_ROLES = [
  MembershipRole.MEMBER,
  MembershipRole.ADMIN,
  MembershipRole.OWNER,
];
export const ADMIN_ROLES = [MembershipRole.ADMIN, MembershipRole.OWNER];

// Membership filters for access checks. Use one of these whenever a query
// decides what somebody may see: people waiting for approval and people who
// were deactivated have a membership row, but no access.
export const ACTIVE_MEMBER = { isActive: true, role: { in: APPROVED_ROLES } };
export const ACTIVE_ADMIN = { isActive: true, role: { in: ADMIN_ROLES } };

export function isAdminRole(role?: string | null) {
  return role === "ADMIN" || role === "OWNER";
}

export async function isChapterAdmin(userId: string, chapterId: string) {
  const membership = await prisma.membership.findFirst({
    where: { userId, chapterId, ...ACTIVE_ADMIN },
    select: { id: true },
  });
  return !!membership;
}

const CHANGEABLE_ROLES: string[] = APPROVED_ROLES;

/**
 * Says why somebody may not change a member's role, or null if they may.
 * Only an owner can make or change an owner, and a chapter always keeps one.
 */
export function roleChangeProblem(change: {
  actorRole: string;
  currentRole: string;
  newRole: string;
  otherActiveOwners: number;
}): string | null {
  const { actorRole, currentRole, newRole, otherActiveOwners } = change;
  if (!CHANGEABLE_ROLES.includes(newRole)) return "Invalid role";
  if (!isAdminRole(actorRole)) return "You must be an admin to change roles";
  if (actorRole !== "OWNER" && (newRole === "OWNER" || currentRole === "OWNER")) {
    return "Only an owner can make or change an owner";
  }
  if (currentRole === "PENDING_MEMBER") {
    return "Approve this person on the Pending Members page first";
  }
  if (currentRole === "OWNER" && newRole !== "OWNER" && otherActiveOwners < 1) {
    return "A chapter needs an owner. Make someone else an owner first.";
  }
  return null;
}
