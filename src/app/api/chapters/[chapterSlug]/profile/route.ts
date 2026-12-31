import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { authOptions } from "@/lib/auth-options";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { profileSchema, type ProfileFormValues } from "@/lib/validations/profile";

// GET: What the signed-in member's profile form starts with
export async function GET(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_MEMBER },
      select: {
        user: { select: { name: true } },
        profile: {
          select: {
            phone: true, major: true, discipline: true, schoolName: true, gradYear: true,
            lineName: true, lineGroup: true, crossingDate: true, bio: true,
          },
        },
      },
    });
    if (!membership) {
      return NextResponse.json({ error: "You are not a member of this chapter" }, { status: 403 });
    }

    const { user, profile } = membership;
    const values: ProfileFormValues = {
      ...profile,
      name: user.name ?? "",
      gradYear: profile?.gradYear?.toString() ?? null,
      crossingDate: profile?.crossingDate?.toISOString().slice(0, 10) ?? null,
    };
    return NextResponse.json({ profile: values });
  } catch (error) {
    console.error("Error reading profile:", error);
    return NextResponse.json({ error: "Could not load your profile" }, { status: 500 });
  }
}

// PUT: Update user profile for specific chapter context
export async function PUT(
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
    
    // Verify user has membership in this chapter
    const membership = await prisma.membership.findUnique({
      where: {
        userId_chapterId: {
          userId: session.user.id,
          chapterId: chapter.id,
        },
        isActive: true,
      },
    });
    
    if (!membership) {
      return NextResponse.json(
        { message: "You are not a member of this chapter" },
        { status: 403 }
      );
    }
    
    // Parse and validate request body
    const body = await request.json();
    const validatedData = profileSchema.safeParse(body);
    
    if (!validatedData.success) {
      return NextResponse.json(
        { message: validatedData.error.errors[0].message, errors: validatedData.error.errors },
        { status: 400 }
      );
    }
    
    const profileData = validatedData.data;
    
    // Extract profile data that should go in the user record
    const { name } = profileData;
    
    // Update user's basic information
    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: { name },
    });
    
    // Extract profile data that should go in the chapter-specific profile
    const { phone, major, discipline, schoolName, gradYear, lineName, lineGroup, crossingDate, bio } = profileData;
    
    // Convert gradYear to a number if it exists
    const gradYearNum = gradYear ? parseInt(gradYear) : null;
    
    // Convert empty date strings to null for Prisma
    const formattedCrossingDate = crossingDate ? new Date(crossingDate) : null;
    
    // Check if a profile already exists for this membership
    const existingProfile = await prisma.profile.findUnique({
      where: { membershipId: membership.id }
    });
    
    if (existingProfile) {
      // Update existing profile
      await prisma.profile.update({
        where: { membershipId: membership.id },
        data: {
          phone,
          major,
          discipline,
          schoolName,
          gradYear: gradYearNum,
          lineName,
          lineGroup,
          crossingDate: formattedCrossingDate,
          bio,
        }
      });
    } else {
      // Create new profile
      await prisma.profile.create({
        data: {
          phone,
          major,
          discipline,
          schoolName,
          gradYear: gradYearNum,
          lineName,
          lineGroup,
          crossingDate: formattedCrossingDate,
          bio,
          membership: {
            connect: { id: membership.id }
          },
          user: {
            connect: { id: session.user.id }
          },
          chapter: {
            connect: { id: chapter.id }
          }
        }
      });
    }
    
    // Create an audit log entry with the profile data for future reference
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        chapterId: chapter.id,
        action: "PROFILE_UPDATED",
        targetType: "USER",
        targetId: session.user.id,
        metadata: {
          phone,
          major,
          discipline,
          schoolName,
          gradYear,
          lineName,
          lineGroup,
          crossingDate,
          bio,
          updatedFields: Object.keys(profileData).filter(key => !!profileData[key as keyof typeof profileData]),
          timestamp: new Date().toISOString(),
        },
      },
    });
    
    return NextResponse.json({
      message: "Profile updated successfully",
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
      },
      profile: {
        phone, 
        major,
        discipline,
        schoolName,
        gradYear,
        lineName,
        lineGroup,
        crossingDate,
        bio
      }
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    return NextResponse.json(
      { message: "Error updating profile" },
      { status: 500 }
    );
  }
}
