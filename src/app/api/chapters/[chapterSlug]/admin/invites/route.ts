import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { addDays } from "date-fns";
import { MembershipRole } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { findUserIdByEmail } from "@/lib/user-lookup";
import { sendEmail } from "@/lib/mail";
import { getInviteLink } from "@/lib/invites";
import { isChapterAdmin } from "@/lib/chapter-access";
import { findRosterPerson } from "@/lib/roster";

// Schema for creating invites
const createInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  role: z.enum(["MEMBER", "ADMIN"]).default("MEMBER"),
});

// GET: List all invites for a chapter via admin dashboard
export async function GET(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    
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
    
    // Check if user is an admin of the chapter
    const isAdmin = await isChapterAdmin(session.user.id, chapter.id);
    
    if (!isAdmin) {
      return NextResponse.json(
        { message: "Not authorized to view invites for this chapter" },
        { status: 403 }
      );
    }
    
    // Get all invites for this chapter
    const invites = await prisma.invite.findMany({
      where: { chapterId: chapter.id },
      include: {
        acceptedBy: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    
    return NextResponse.json({ invites });
  } catch (error) {
    console.error("Error fetching invites:", error);
    return NextResponse.json(
      { message: "Error fetching invites" },
      { status: 500 }
    );
  }
}

// POST: Create a new invite via admin dashboard
export async function POST(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    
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
    
    // Check if user is an admin of the chapter
    const isAdmin = await isChapterAdmin(session.user.id, chapter.id);
    
    if (!isAdmin) {
      return NextResponse.json(
        { message: "Not authorized to create invites for this chapter" },
        { status: 403 }
      );
    }
    
    // Parse and validate request body
    const body = await request.json();
    const validationResult = createInviteSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { message: "Invalid invite data", errors: validationResult.error.errors },
        { status: 400 }
      );
    }
    
    const { email, role } = validationResult.data;
    
    // Check if user is already a member
    const existingUserId = await findUserIdByEmail(email);
    const existingMembership =
      existingUserId &&
      (await prisma.membership.findUnique({
        where: { userId_chapterId: { userId: existingUserId, chapterId: chapter.id } },
        select: { role: true },
      }));
    
    if (existingMembership) {
      return NextResponse.json(
        {
          message:
            existingMembership.role === MembershipRole.PENDING_MEMBER
              ? "This person already asked to join. Approve them on the Pending Members page."
              : "This person is already a member of this chapter",
        },
        { status: 400 }
      );
    }
    
    const listed = await findRosterPerson(prisma, chapter.id, email);
    if (listed?.memberships[0]?.isActive === false) {
      return NextResponse.json(
        { message: "This person is on your member list, but deactivated. Reactivate them first." },
        { status: 400 }
      );
    }

    // Check if there's already a pending invite for this email
    const existingInvite = await prisma.invite.findFirst({
      where: {
        email,
        chapterId: chapter.id,
        accepted: false,
        expiresAt: {
          gt: new Date(),
        },
      },
    });
    
    if (existingInvite) {
      return NextResponse.json(
        { message: "An active invite already exists for this email" },
        { status: 400 }
      );
    }
    
    // Create the invite
    const invite = await prisma.invite.create({
      data: {
        email,
        role: role as MembershipRole,
        chapterId: chapter.id,
        createdById: session.user.id,
        expiresAt: addDays(new Date(), 7), // Expires in 7 days
      },
    });
    
    const inviter = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true },
    });

    const emailResult = await sendEmail(email, "chapterInvite", {
      inviteLink: getInviteLink(chapter.slug, invite.token),
      chapterName: chapter.name,
      inviterName: inviter?.name || "A chapter administrator",
      roleName: role === "ADMIN" ? "Administrator" : "Member",
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        chapterId: chapter.id,
        action: "INVITE_CREATED",
        targetType: "INVITE",
        targetId: invite.id,
        metadata: { email: invite.email, role: invite.role },
      },
    });

    return NextResponse.json({ 
      message: "Invite created successfully",
      emailSent: emailResult.success,
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        expiresAt: invite.expiresAt,
      }
    });
    
  } catch (error) {
    console.error("Error creating invite:", error);
    return NextResponse.json(
      { message: "Error creating invite" },
      { status: 500 }
    );
  }
}

// DELETE: Revoke an invite (used for batch operations in admin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const { searchParams } = new URL(request.url);
    const inviteId = searchParams.get('id');

    if (!inviteId) {
      return NextResponse.json(
        { message: "Invite ID is required" },
        { status: 400 }
      );
    }
    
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
    
    // Check if user is an admin of the chapter
    const isAdmin = await isChapterAdmin(session.user.id, chapter.id);
    
    if (!isAdmin) {
      return NextResponse.json(
        { message: "Not authorized to revoke invites for this chapter" },
        { status: 403 }
      );
    }
    
    // Verify the invite belongs to this chapter
    const invite = await prisma.invite.findUnique({
      where: { id: inviteId },
    });
    
    if (!invite) {
      return NextResponse.json(
        { message: "Invite not found" },
        { status: 404 }
      );
    }
    
    if (invite.chapterId !== chapter.id) {
      return NextResponse.json(
        { message: "Invite does not belong to this chapter" },
        { status: 403 }
      );
    }
    
    // Delete the invite
    await prisma.invite.delete({
      where: { id: inviteId },
    });
    
    return NextResponse.json({ 
      message: "Invite revoked successfully" 
    });
    
  } catch (error) {
    console.error("Error revoking invite:", error);
    return NextResponse.json(
      { message: "Error revoking invite" },
      { status: 500 }
    );
  }
}
