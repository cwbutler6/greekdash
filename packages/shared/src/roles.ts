export type MembershipRole = "MEMBER" | "ADMIN" | "OWNER" | "PENDING_MEMBER";

export const roleLabels: Record<MembershipRole, string> = {
  MEMBER: "Member",
  ADMIN: "Admin",
  OWNER: "Owner",
  PENDING_MEMBER: "Waiting for approval",
};

export function isAdminRole(role?: string | null) {
  return role === "ADMIN" || role === "OWNER";
}
