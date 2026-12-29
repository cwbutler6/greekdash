import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChapterAccess } from "@/lib/auth";
import { MembershipRole } from "@/generated/prisma";
import { roleChangeProblem } from "@/lib/chapter-access";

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
      include: { chapter: true }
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

    // Only an owner can make or change an owner, and a chapter always keeps one
    const problem = roleChangeProblem({
      actorRole: adminMembership.role,
      currentRole: targetMembership.role,
      newRole: role,
      otherActiveOwners: await prisma.membership.count({
        where: {
          chapterId: targetMembership.chapterId,
          role: MembershipRole.OWNER,
          isActive: true,
          id: { not: memberId },
        },
      }),
    });
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 403 });
    }

    // Update the role
    const updatedMembership = await prisma.membership.update({
      where: { id: memberId },
      data: { role }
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
