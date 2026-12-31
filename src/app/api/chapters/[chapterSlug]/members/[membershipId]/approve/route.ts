import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/mail";
import { isChapterAdmin } from "@/lib/chapter-access";
import { giveNewMemberDues } from "@/lib/new-member-dues";
import { listChanges, personName, recordChange } from "@/lib/change-history";

// POST: Approve a pending membership request
export async function POST(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string; membershipId: string }> }
) {
  try {
    const { chapterSlug, membershipId } = await params;
    
    // Get current authenticated user
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }
    
    // Find chapter by slug
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
    });
    
    if (!chapter) {
      return NextResponse.json(
        { message: "Chapter not found" },
        { status: 404 }
      );
    }
    
    // Check if user is an admin of this chapter
    const isAdmin = await isChapterAdmin(session.user.id, chapter.id);
    
    if (!isAdmin) {
      return NextResponse.json(
        { message: "You do not have permission to approve members" },
        { status: 403 }
      );
    }
    
    // Find the membership
    const membership = await prisma.membership.findUnique({
      where: { 
        id: membershipId,
      },
      include: {
        user: true,
      },
    });
    
    if (!membership) {
      return NextResponse.json(
        { message: "Membership not found" },
        { status: 404 }
      );
    }
    
    // Ensure the membership belongs to the specified chapter
    if (membership.chapterId !== chapter.id) {
      return NextResponse.json(
        { message: "Membership not found in this chapter" },
        { status: 404 }
      );
    }
    
    // Check if the membership is actually pending
    if (membership.role !== "PENDING_MEMBER") {
      return NextResponse.json(
        { message: "This membership is not pending approval" },
        { status: 400 }
      );
    }
    
    // Update the membership to change role from PENDING_MEMBER to MEMBER
    const updatedMembership = await prisma.$transaction(async (tx) => {
      const updated = await tx.membership.update({
        where: { id: membershipId },
        data: {
          role: "MEMBER",
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });
      await recordChange(tx, {
        chapterId: chapter.id,
        actor: { userId: session.user.id },
        action: "role.approved",
        recordId: membershipId,
        summary: `Approved ${personName(updated.user)} to join`,
        changes: listChanges(membership, updated, { role: ["Role", "choice"] }),
      });
      return updated;
    });

    await giveNewMemberDues(chapter.id, updatedMembership.userId);

    if (updatedMembership.user.email) {
      const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
      await sendEmail(updatedMembership.user.email, "memberApproval", {
        loginLink: `${baseUrl}/login`,
        chapterName: chapter.name,
        memberName: updatedMembership.user.name || "there",
      });
    }
    
    return NextResponse.json({
      message: "Membership request approved successfully",
      membership: updatedMembership,
    });
    
  } catch (error) {
    console.error("Error approving membership:", error);
    return NextResponse.json(
      { message: "An error occurred while approving the membership" },
      { status: 500 }
    );
  }
}
