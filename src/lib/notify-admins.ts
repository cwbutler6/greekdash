import { prisma } from "@/lib/db";
import { ACTIVE_ADMIN } from "@/lib/chapter-access";
import { sendEmail } from "@/lib/mail";

interface AdminNotice {
  subject: string;
  message: string;
  /** Page on this site, starting with a slash. */
  path?: string;
  linkText?: string;
  replyTo?: string;
}

/**
 * Emails a chapter's admins and owners. Returns how many emails went out, and
 * never throws: what the notice is about has already been saved.
 */
export async function notifyChapterAdmins(
  chapter: { id: string; name: string },
  { subject, message, path, linkText, replyTo }: AdminNotice
): Promise<number> {
  try {
    const admins = await prisma.membership.findMany({
      where: { chapterId: chapter.id, ...ACTIVE_ADMIN },
      select: { user: { select: { email: true } } },
    });
    const emails = admins.flatMap(({ user }) => (user.email ? [user.email] : []));
    const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
    const results = await Promise.all(
      emails.map((email) =>
        sendEmail(
          email,
          "adminNotice",
          { chapterName: chapter.name, subject, message, link: path && `${baseUrl}${path}`, linkText },
          { replyTo }
        )
      )
    );
    return results.filter(({ success }) => success).length;
  } catch (error) {
    console.error("Could not email the chapter admins:", error);
    return 0;
  }
}
