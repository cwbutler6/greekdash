import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { withApiLogging } from "@/lib/api-logger";
import { logAuditEntry } from "@/lib/audit";
import { APPROVED_ROLES } from "@/lib/chapter-access";
import { linkRosterPerson, RosterPersonGoneError } from "@/lib/roster";

const linkSchema = z.object({ accountMembershipId: z.string().min(1) });

// API route for when someone on the list joined with a different email: joins
// their record to the member they became.
export const POST = withApiLogging(async (
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string; membershipId: string }> }
) => {
  const { chapterSlug, membershipId } = await params;
  const { user, membership } = await requireChapterAdmin(chapterSlug);
  const { chapterId } = membership;

  const parsed = linkSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Pick the member they became" }, { status: 400 });
  }

  try {
    const link = await prisma.$transaction(async (tx) => {
      const [listed, account] = await Promise.all([
        tx.membership.findFirst({
          where: { id: membershipId, chapterId, user: { rosterChapterId: chapterId } },
          select: { userId: true },
        }),
        tx.membership.findFirst({
          where: {
            id: parsed.data.accountMembershipId,
            chapterId,
            role: { in: APPROVED_ROLES },
            user: { rosterChapterId: null },
          },
          select: { userId: true, role: true, user: { select: { name: true } } },
        }),
      ]);
      if (!listed || !account) throw new RosterPersonGoneError();
      const result = await linkRosterPerson(tx, {
        rosterUserId: listed.userId,
        userId: account.userId,
        chapterId,
        newRole: account.role,
      });
      return { ...result, accountName: account.user.name };
    });

    await logAuditEntry({
      userId: user.id,
      chapterId,
      action: "member.linked",
      targetType: "membership",
      targetId: link.membership.id,
      metadata: { targetUserName: link.accountName, listedName: link.listedName },
    });
    return NextResponse.json({ success: true, repeatedPlans: link.repeatedPlans });
  } catch (error) {
    if (error instanceof RosterPersonGoneError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}, 'chapters/[chapterSlug]/members/[membershipId]/link');
