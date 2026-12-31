import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChapterAccess } from "@/lib/auth";
import { MembershipRole } from "@/generated/prisma";
import { logAuditEntry } from "@/lib/audit";
import { ACTIVE_ADMIN, roleChangeProblem } from "@/lib/chapter-access";
import { hasAccount } from "@/lib/roster";
import { listChanges, personName, recordChange } from "@/lib/change-history";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const memberId = formData.get('memberId') as string;
    const role = formData.get('role') as MembershipRole;
    const chapterSlug = formData.get('chapterSlug') as string;

    if (!memberId || !role || !chapterSlug) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Get the authenticated user and membership with access check
    const { membership: adminMembership } = await requireChapterAccess(chapterSlug);

    // Check if the user has admin privileges
    if (
      adminMembership.role !== MembershipRole.ADMIN &&
      adminMembership.role !== MembershipRole.OWNER
    ) {
      return NextResponse.json(
        { error: "You must be an admin to perform this action" },
        { status: 403 }
      );
    }

    // Verify the target member belongs to the same chapter
    const targetMembership = await prisma.membership.findUnique({
      where: { id: memberId },
      include: { chapter: true, user: { select: { name: true, email: true, rosterChapterId: true } } }
    });

    if (!targetMembership) {
      return NextResponse.json(
        { error: "Membership not found" },
        { status: 404 }
      );
    }

    // Check if the membership is in the correct chapter
    if (targetMembership.chapter.slug !== chapterSlug) {
      return NextResponse.json(
        { error: "Member not found in this chapter" },
        { status: 404 }
      );
    }

    // Nobody can sign in as them yet, so they can't be the chapter's admin or owner
    if (!hasAccount(targetMembership.user) && role !== MembershipRole.MEMBER) {
      return NextResponse.json(
        { error: "This person hasn't signed up yet. Change their role after they join." },
        { status: 403 }
      );
    }

    // Only an owner can make or change an owner, and a chapter always keeps one.
    // Role changes in a chapter run one at a time, so read the roles again
    // once it is our turn.
    const { chapterId } = targetMembership;
    const { problem, previousRole, updatedMembership } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Chapter" WHERE "id" = ${chapterId} FOR UPDATE`;
      const actor = await tx.membership.findFirst({
        where: { id: adminMembership.id, chapterId, ...ACTIVE_ADMIN },
        select: { role: true },
      });
      const target = await tx.membership.findFirstOrThrow({
        where: { id: memberId, chapterId },
        select: { role: true },
      });
      const otherActiveOwners = await tx.membership.count({
        where: {
          chapterId,
          role: MembershipRole.OWNER,
          isActive: true,
          id: { not: memberId },
        },
      });
      const problem = roleChangeProblem({
        actorRole: actor?.role ?? "",
        currentRole: target.role,
        newRole: role,
        otherActiveOwners,
      });
      if (problem) return { problem };
      const updatedMembership = await tx.membership.update({
        where: { id: memberId },
        data: { role },
      });
      if (target.role !== role) {
        await recordChange(tx, {
          chapterId,
          actor: { userId: adminMembership.userId },
          action: "role.changed",
          recordId: memberId,
          summary: `Changed ${personName(targetMembership.user)}'s role`,
          changes: listChanges(target, updatedMembership, { role: ["Role", "choice"] }),
        });
      }
      return { previousRole: target.role, updatedMembership };
    });
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 403 });
    }

    await logAuditEntry({
      userId: adminMembership.userId,
      chapterId,
      action: 'member.role_changed',
      targetType: 'membership',
      targetId: memberId,
      metadata: {
        targetUserName: targetMembership.user?.name,
        targetUserEmail: targetMembership.user?.email,
        from: previousRole,
        to: role,
      },
    });

    return NextResponse.json({ success: true, membership: updatedMembership });
  } catch (error) {
    console.error("Error updating member role:", error);
    return NextResponse.json(
      { error: "Failed to update member role" },
      { status: 500 }
    );
  }
}
