import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { compare, hash } from "bcrypt";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { z } from "zod";
import { findUserIdByEmail, normalizeEmail } from "@/lib/user-lookup";
import { giveNewMemberDues } from "@/lib/new-member-dues";
import { existingMembershipMessage } from "@/lib/membership-messages";
import { findRosterPerson, linkRosterPerson } from "@/lib/roster";
import { personName, recordChange, sentenceCase } from "@/lib/change-history";

// Validation schema for accepting an invite
const acceptInviteSchema = z.object({
  inviteToken: z.string().min(1, "Invite token is required"),
  // Not needed when the invited person is already signed in
  fullName: z.string().min(3, "Full name must be at least 3 characters").optional(),
  password: z.string().min(8, "Password must be at least 8 characters").optional(),
  email: z.string().email("Please enter a valid email address"),
});

export async function POST(request: Request) {
  try {
    // Parse request body
    const body = await request.json();
    const validationResult = acceptInviteSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { message: "Invalid input data", errors: validationResult.error.format() },
        { status: 400 }
      );
    }
    
    const { inviteToken, fullName, email, password } = validationResult.data;
    
    // Find the invite
    const invite = await prisma.invite.findUnique({
      where: { token: inviteToken },
      include: {
        chapter: true,
      },
    });
    
    // Validate invite
    if (!invite) {
      return NextResponse.json(
        { message: "Invite not found" },
        { status: 404 }
      );
    }
    
    if (invite.expiresAt < new Date()) {
      return NextResponse.json(
        { message: "Invite has expired" },
        { status: 400 }
      );
    }
    
    if (invite.accepted) {
      return NextResponse.json(
        { message: "Invite has already been used" },
        { status: 400 }
      );
    }
    
    // Ensure the email matches the invited email
    if (invite.email.toLowerCase() !== email.toLowerCase()) {
      return NextResponse.json(
        { message: "Email does not match the invited email address" },
        { status: 400 }
      );
    }
    
    // Check if user with this email already exists
    const existingUserId = await findUserIdByEmail(email);
    let user = existingUserId === null ? null : await prisma.user.findUnique({
      where: { id: existingUserId },
      omit: { password: false },
      include: {
        memberships: {
          where: {
            chapterId: invite.chapterId,
          },
        },
      },
    });
    
    // If the user already has a membership in this chapter, return error
    if (user && user.memberships.length > 0) {
      return NextResponse.json(
        { message: "You are already a member of this chapter" },
        { status: 400 }
      );
    }
    
    // An officer may have added this person to the member list already
    const listed = await findRosterPerson(prisma, invite.chapterId, invite.email);
    if (listed?.memberships[0] && !listed.memberships[0].isActive) {
      return NextResponse.json(
        { message: existingMembershipMessage(listed.memberships[0]) },
        { status: 403 }
      );
    }

    // An invite link alone must not open someone else's account
    if (user) {
      const session = await getServerSession(authOptions);
      const isSignedIn = session?.user?.id === user.id;
      const passwordMatches =
        !!password && !!user.password && (await compare(password, user.password));

      if (!isSignedIn && !passwordMatches) {
        return NextResponse.json(
          { message: "You already have a GreekDash account. Use its password here, or sign in and open this link again." },
          { status: 401 }
        );
      }
    } else if (!fullName || !password) {
      return NextResponse.json(
        { message: "Enter your name and a password to create your account" },
        { status: 400 }
      );
    }

    const hashedPassword = user ? null : await hash(password!, 12);

    // Start transaction to create user (if needed), membership, and mark invite as accepted
    const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // If user doesn't exist, create a new one
      if (!user) {
        // Create user with included membership
        user = await tx.user.create({
          data: {
            name: fullName,
            email: normalizeEmail(email),
            password: hashedPassword,
          },
          include: {
            memberships: true,
          },
        });
        
        // TypeScript workaround: ensure the user has memberships array
        user = {
          ...user,
          memberships: [],
        };
      }
      
      // Create membership with the role specified in the invite
      const person = await findRosterPerson(tx, invite.chapterId, invite.email);
      const link = person && await linkRosterPerson(tx, {
        rosterUserId: person.id,
        userId: user!.id,
        chapterId: invite.chapterId,
        newRole: invite.role,
      });
      const membership = link?.membership ?? await tx.membership.create({
        data: {
          userId: user!.id,
          chapterId: invite.chapterId,
          role: invite.role, // Use the role specified in the invite (MEMBER or ADMIN)
        },
      });
      
      // Mark invite as accepted
      const updatedInvite = await tx.invite.update({
        where: { id: invite.id },
        data: {
          accepted: true,
          acceptedAt: new Date(),
          acceptedById: user!.id,
        },
      });
      
      const inviter = invite.createdById
        ? await tx.user.findUnique({ where: { id: invite.createdById }, select: { name: true, email: true } })
        : null;
      await recordChange(tx, {
        chapterId: invite.chapterId,
        actor: { userId: user!.id },
        action: "role.joined",
        recordId: membership.id,
        summary: `Joined as ${sentenceCase(membership.role)}${inviter ? `, invited by ${personName(inviter)}` : ""}`,
      });
      
      return { user, membership, updatedInvite, wasOnList: Boolean(link?.wasOnList) };
    });
    
    // The user object must exist at this point due to the transaction logic
    if (!result.user) {
      return NextResponse.json(
        { message: "User creation failed during invite acceptance" },
        { status: 500 }
      );
    }

    // Officers have already set the dues of anyone on their list
    if (!result.wasOnList) await giveNewMemberDues(invite.chapterId, result.user.id);

    return NextResponse.json({
      message: "Invite successfully accepted",
      userId: result.user.id,
      chapterSlug: invite.chapter.slug,
      role: result.membership.role,
    });
    
  } catch (error) {
    console.error("Error accepting invite:", error);
    return NextResponse.json(
      { message: "An error occurred while accepting the invite" },
      { status: 500 }
    );
  }
}
