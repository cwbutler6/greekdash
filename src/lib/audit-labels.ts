/** What each logged action is called on the page. Older parts of the app write some of them in capitals. */
const actionLabels: Record<string, string> = {
  UPLOAD_FILE: "Uploaded a file",
  RENAME_FILE: "Renamed a file",
  DELETE_FILE: "Deleted a file",
  CHAPTER_BROADCAST: "Sent a broadcast",
  INVITE_CREATED: "Sent an invitation",
  INVITE_RESENT: "Resent an invitation",
  "member.role_changed": "Changed a member's role",
  "member.deactivated": "Deactivated a member",
  "member.reactivated": "Reactivated a member",
  "member.exported": "Exported the member list",
  "website.published": "Published the chapter website",
  "website.unpublished": "Took the chapter website down",
  "member.added": "Added a member",
  "member.imported": "Imported members",
  "member.updated": "Changed a member's details",
  "member.linked": "Linked a member to their account",
  PROFILE_UPDATED: "Updated their profile",
  PASSWORD_RESET_REQUESTED: "Asked for a password reset",
  PASSWORD_RESET_COMPLETED: "Reset their password",
};

/** Only actions the app really logs, so no choice leads to an empty page by design */
export const auditActionOptions = Object.entries(actionLabels).map(([value, label]) => ({ value, label }));

export function auditActionLabel(action: string): string {
  if (actionLabels[action]) return actionLabels[action];
  const words = action.replace(/[._]/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function auditTargetLabel(targetType: string): string {
  return targetType.charAt(0).toUpperCase() + targetType.slice(1).toLowerCase();
}
