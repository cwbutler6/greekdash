/** The page an invited person opens to create their account and join. */
export function getInviteLink(chapterSlug: string, token: string): string {
  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  return `${baseUrl}/${chapterSlug}/join?token=${encodeURIComponent(token)}`;
}
