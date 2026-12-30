import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma";
import { compare, hash } from "bcrypt";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { findUserIdByEmail, normalizeEmail } from "@/lib/user-lookup";
import { notifyChapterAdmins } from "@/lib/notify-admins";
import { existingMembershipMessage } from "@/lib/membership-messages";
import { 
  joinFormLimiter, 
  getClientIP, 
  validateHoneypot, 
  validateFormTiming, 
  sanitizeInput 
} from "@/lib/rate-limit";

// Enhanced validation schema with spam protection
const joinChapterSchema = z.object({
  fullName: z.string().min(3, "Full name must be at least 3 characters").max(100, "Name must be less than 100 characters"),
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  joinCode: z.string().min(1, "Join code is required"),
  // Honeypot fields
  website: z.string().optional(),
  phone: z.string().optional(),
  // Timing validation
  formStartTime: z.number().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    
    // Get client IP for rate limiting
    const clientIP = getClientIP(request);
    
    // Check rate limit (per network, since a whole chapter may share one)
    const rateLimitResult = joinFormLimiter.check(clientIP);
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { 
          message: "Too many join attempts. Please try again later.",
          rateLimited: true,
          resetTime: rateLimitResult.resetTime
        },
        { status: 429 }
      );
    }
    
    // Parse request body
    const body = await request.json();
    const validationResult = joinChapterSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { message: "Invalid input data", errors: validationResult.error.format() },
        { status: 400 }
      );
    }
    
    const { fullName, email, password, joinCode, website, phone, formStartTime } = validationResult.data;
    
    // Validate honeypot fields
    if (!validateHoneypot({ website, phone }, ['website', 'phone'])) {
      console.warn(`Honeypot triggered for join form from IP: ${clientIP}`);
      return NextResponse.json(
        { message: "Invalid form submission" },
        { status: 400 }
      );
    }
    
    // Validate form timing (minimum 3 seconds)
    if (formStartTime && !validateFormTiming(formStartTime, 3000)) {
      console.warn(`Form submitted too quickly from IP: ${clientIP}`);
      return NextResponse.json(
        { message: "That was very quick, so we need to check you are not a robot. Wait a few seconds, then try again." },
        { status: 400 }
      );
    }
    
    // Sanitize inputs
    const sanitizedFullName = sanitizeInput(fullName);
    
    // Check if chapter exists
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
    });
    
    if (!chapter) {
      return NextResponse.json(
        { message: "Chapter not found" },
        { status: 404 }
      );
    }
    
    // Validate join code
    if (chapter.joinCode.toLowerCase() !== joinCode.trim().toLowerCase()) {
      return NextResponse.json(
        { message: "Invalid join code" },
        { status: 400 }
      );
    }
    
    // Check if user with this email already exists
    const existingUserId = await findUserIdByEmail(email);
    const existingUser = existingUserId
      ? await prisma.user.findUnique({
          where: { id: existingUserId },
          omit: { password: false },
          include: { memberships: { where: { chapterId: chapter.id } } },
        })
      : null;

    // A join code must not let someone act for another person's account
    if (existingUser && !(existingUser.password && (await compare(password, existingUser.password)))) {
      return NextResponse.json(
        { message: "You already have a GreekDash account. Use its password here, or sign in first and then enter the join code." },
        { status: 401 }
      );
    }

    // If user already has a membership with this chapter, return error
    if (existingUser && existingUser.memberships.length > 0) {
      return NextResponse.json(
        { message: existingMembershipMessage(existingUser.memberships[0]) },
        { status: 400 }
      );
    }

    const hashedPassword = existingUser ? null : await hash(password, 12);

    // Create the user (if needed) and the membership together
    const userId = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const id =
        existingUser?.id ??
        (
          await tx.user.create({
            data: {
              name: sanitizedFullName,
              email: normalizeEmail(email),
              password: hashedPassword,
            },
          })
        ).id;

      await tx.membership.create({
        data: {
          userId: id,
          chapterId: chapter.id,
          role: "PENDING_MEMBER", // Set as pending member awaiting approval
        },
      });
      return id;
    });

    await notifyChapterAdmins(chapter, {
      subject: `${sanitizedFullName} asked to join ${chapter.name}`,
      message: `${sanitizedFullName} (${normalizeEmail(email)}) entered your join code and is waiting for approval.`,
      path: `/${chapter.slug}/admin/pending`,
      linkText: "Review the request",
    });

    return NextResponse.json({
      message: "Your request to join has been submitted and is pending approval",
      userId,
      isPending: true,
    });
    
  } catch (error) {
    console.error("Error in chapter join process:", error);
    return NextResponse.json(
      { message: "An error occurred during the join process" },
      { status: 500 }
    );
  }
}
