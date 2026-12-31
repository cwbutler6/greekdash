import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { withApiLogging } from "@/lib/api-logger";
import { logAuditEntry } from "@/lib/audit";
import { rosterPersonSchema } from "@/lib/member-import";
import { detailsOf, hasDetails } from "@/lib/roster-people";

// API route to change what an officer typed about someone who hasn't signed up.
// Once a person has an account, only they can change their own details.
export const PATCH = withApiLogging(async (
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string; membershipId: string }> }
) => {
  const { chapterSlug, membershipId } = await params;
  const { user, membership } = await requireChapterAdmin(chapterSlug);
  const { chapterId } = membership;

  const body = await request.json().catch(() => null);
  const parsed = rosterPersonSchema.safeParse(body?.person);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const person = parsed.data;

  const problem = await prisma.$transaction(async (tx) => {
    // The same lock as adding people, so an email can't be used twice
    await tx.$queryRaw`SELECT "id" FROM "Chapter" WHERE "id" = ${chapterId} FOR UPDATE`;
    const target = await tx.membership.findFirst({
      where: { id: membershipId, chapterId, user: { rosterChapterId: chapterId } },
      select: { userId: true },
    });
    if (!target) return { error: "This person has signed up or is no longer on your list. Refresh the page.", status: 409 };

    if (person.email) {
      const taken = await tx.user.findFirst({
        where: {
          id: { not: target.userId },
          OR: [
            { rosterChapterId: chapterId, contactEmail: person.email },
            { email: { equals: person.email.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" }, memberships: { some: { chapterId } } },
          ],
        },
        select: { name: true },
      });
      if (taken) return { error: `${taken.name || "Someone else"} already has that email in your chapter's records`, status: 409 };
    }

    await tx.user.update({
      where: { id: target.userId },
      data: { name: person.name, contactEmail: person.email },
    });
    const details = detailsOf(person);
    if (hasDetails(person)) {
      await tx.profile.upsert({
        where: { membershipId },
        create: { ...details, membershipId, chapterId, userId: target.userId },
        update: details,
      });
    } else {
      await tx.profile.updateMany({ where: { membershipId }, data: details });
    }
    return null;
  });
  if (problem) return NextResponse.json({ error: problem.error }, { status: problem.status });

  await logAuditEntry({
    userId: user.id,
    chapterId,
    action: "member.updated",
    targetType: "membership",
    targetId: membershipId,
    metadata: { targetUserName: person.name, targetUserEmail: person.email },
  });
  return NextResponse.json({ success: true });
}, 'chapters/[chapterSlug]/members/[membershipId]');
