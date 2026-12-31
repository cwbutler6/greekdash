import { encode, type JWT } from "next-auth/jwt";
import { prisma } from "@/lib/db";
import type { MobileSession } from "@greekdash/shared/api";

const THIRTY_DAYS = 30 * 24 * 60 * 60;

/**
 * What the phone app needs to know about who is signed in, with a fresh token.
 * The app asks for it each time it opens, so it hears about a new role or
 * chapter, and stays signed in while it is used. Null if the account is gone.
 */
export async function mobileSession(userId: string): Promise<MobileSession | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      memberships: {
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          chapter: {
            select: { id: true, slug: true, name: true, primaryColor: true, secondaryColor: true },
          },
        },
      },
    },
  });
  if (!user?.email) return null; // Deleted accounts have no email

  const { memberships, ...account } = user;
  const claims: JWT = {
    ...account,
    sub: user.id,
    memberships: memberships.map(({ id, role, chapter }) => ({
      id,
      role,
      chapterId: chapter.id,
      chapterSlug: chapter.slug,
    })),
  };
  const token = await encode({ token: claims, secret: process.env.NEXTAUTH_SECRET!, maxAge: THIRTY_DAYS });
  return { token, user: { ...account, email: user.email }, memberships };
}
