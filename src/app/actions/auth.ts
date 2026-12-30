'use server'

import { getSession } from '@/lib/auth';
import { isReservedSlug } from '@/lib/reserved-slugs';
import { prisma } from '@/lib/db';
import { z } from 'zod';
import { MembershipRole } from '@/generated/prisma';
import { chapterNameSchema } from '@/lib/validations/chapter';
import { notifyChapterAdmins } from '@/lib/notify-admins';

// Shared validation schemas
const chapterSlugSchema = z
  .string()
  .min(3, "Chapter URL must be at least 3 characters")
  .max(30, "Chapter URL must be at most 30 characters")
  .regex(/^[a-z0-9-]+$/, "Chapter URL must only contain lowercase letters, numbers, and hyphens")
  .transform(val => val.toLowerCase());

// Validation schema for chapter creation by someone who is already signed in
const googleChapterSchema = z.object({
  chapterName: chapterNameSchema,
  chapterSlug: chapterSlugSchema,
});

// Validation schema for joining chapter
const joinChapterSchema = z.object({
  chapterSlug: chapterSlugSchema,
  joinCode: z.string().min(1, "Join code is required"),
});

// Interfaces
interface JoinChapterFormData {
  chapterSlug: string;
  joinCode: string;
}

interface ChapterAvailabilityResult {
  available: boolean;
  message: string;
}

type CreateChapterResult = { redirectUrl: string } | { error: string };

// Type-safe form data extraction
function extractFormDataSafely<T extends Record<string, unknown>>(
  formData: FormData, 
  schema: z.ZodSchema<T>
): T {
  const rawData: Record<string, FormDataEntryValue> = {};
  
  // Extract form data entries with proper typing
  for (const [key, value] of formData.entries()) {
    rawData[key] = value;
  }
  
  const result = schema.safeParse(rawData);
  
  if (!result.success) {
    const errorMessage = result.error.errors[0]?.message || 'Invalid form data';
    throw new Error(errorMessage);
  }
  
  return result.data;
}

function validateJoinChapterData(formData: FormData): JoinChapterFormData {
  return extractFormDataSafely(formData, joinChapterSchema);
}

function validateSlugFormat(slug: string): { isValid: boolean; message: string } {
  const result = chapterSlugSchema.safeParse(slug);
  return {
    isValid: result.success,
    message: result.success ? 'Valid format' : (result.error.errors[0]?.message || 'Invalid format')
  };
}

async function findChapterBySlug(slug: string) {
  return await prisma.chapter.findUnique({
    where: { slug }
  });
}

async function findChapterBySlugAndJoinCode(slug: string, joinCode: string) {
  return await prisma.chapter.findFirst({
    where: {
      slug,
      joinCode: { equals: joinCode.trim().replace(/[\\%_]/g, "\\$&"), mode: "insensitive" }
    }
  });
}

async function checkExistingMembership(userId: string, chapterId: string) {
  return await prisma.membership.findFirst({
    where: {
      userId,
      chapterId
    }
  });
}

// Exported functions
export async function checkChapterSlugAvailability(slug: string): Promise<ChapterAvailabilityResult> {
  const validation = validateSlugFormat(slug);
  if (!validation.isValid) {
    return { available: false, message: validation.message };
  }
  
  const existingChapter = await findChapterBySlug(slug);
  
  return {
    available: !existingChapter,
    message: existingChapter ? 'This chapter URL is already taken' : 'Available'
  };
}

// Errors come back as data: Next.js hides the message of an error thrown here in production
export async function createChapterForGoogleUser(formData: FormData): Promise<CreateChapterResult> {
  const session = await getSession();
  if (!session?.user?.id) {
    return { error: 'You must be logged in to create a chapter' };
  }

  const parsed = googleChapterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || 'Invalid form data' };
  }
  const { chapterName, chapterSlug } = parsed.data;

  try {
    if (isReservedSlug(chapterSlug) || (await findChapterBySlug(chapterSlug))) {
      return { error: 'Chapter URL is already taken' };
    }

    await prisma.chapter.create({
      data: {
        slug: chapterSlug,
        name: chapterName,
        memberships: {
          create: { userId: session.user.id, role: MembershipRole.OWNER }
        },
        subscription: { create: {} } // Free plan, like the email sign-up
      }
    });

    return { redirectUrl: `/${chapterSlug}/admin` };
  } catch (error) {
    console.error('Error creating a chapter for a signed-in user:', error);
    return { error: 'Could not create your chapter. Please try again.' };
  }
}

// Errors come back as data here too
export async function joinChapterForSocialUser(
  formData: FormData
): Promise<{ redirectUrl: string } | { error: string }> {
  const session = await getSession();
  
  if (!session?.user?.id) {
    return { error: 'You must be logged in to join a chapter' };
  }

  try {
    const validatedData = validateJoinChapterData(formData);

    // Find the chapter and validate join code
    const chapter = await findChapterBySlugAndJoinCode(
      validatedData.chapterSlug, 
      validatedData.joinCode
    );

    if (!chapter) {
      return { error: 'Invalid chapter URL or join code' };
    }

    // Check if user already has a membership with this chapter
    const existingMembership = await checkExistingMembership(session.user.id, chapter.id);

    if (existingMembership) {
      return { error: 'You are already a member or have a pending request for this chapter' };
    }

    // Create membership as PENDING_MEMBER
    await prisma.membership.create({
      data: {
        userId: session.user.id,
        chapterId: chapter.id,
        role: "PENDING_MEMBER"
      }
    });

    const who = session.user.name || session.user.email || 'Someone';
    await notifyChapterAdmins(chapter, {
      subject: `${who} asked to join ${chapter.name}`,
      message: `${who} (${session.user.email}) entered your join code and is waiting for approval.`,
      path: `/${chapter.slug}/admin/pending`,
      linkText: 'Review the request',
    });

    return { redirectUrl: `/${validatedData.chapterSlug}/pending` };
  } catch (error) {
    console.error('Error joining chapter for social user:', error);
    return { error: 'Could not send your request. Check the chapter URL and join code, then try again.' };
  }
}
