/** Why someone who already has a membership can't ask to join the chapter again. */
export function existingMembershipMessage(membership: { isActive: boolean }): string {
  return membership.isActive
    ? "You are already a member or have a pending request for this chapter"
    : "Your membership in this chapter is turned off. Ask a chapter admin to turn it back on.";
}
