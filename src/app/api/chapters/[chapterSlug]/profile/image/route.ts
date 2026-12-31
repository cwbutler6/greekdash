import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { profileImageKey, profileImageUrl } from '@/lib/profile-images';
import { deleteObject } from '@/lib/storage';
import { finishUpload, UploadError } from '@/lib/storage/uploads';

/** Clears a photo nobody uses any more. The person's change is already saved, so a failure is only logged. */
async function deletePhoto(savedUrl: string | null | undefined) {
  const key = profileImageKey(savedUrl);
  if (!key) return;
  await deleteObject(key).catch((error) => console.error('Could not delete an old profile photo:', error));
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    // Check authentication
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Await params to get the chapterSlug in Next.js 15
    const { chapterSlug } = await params;

    // Get the user and their membership in this chapter
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      include: {
        memberships: {
          where: { chapter: { slug: chapterSlug }, isActive: true },
          include: { profile: true },
        },
      },
    });

    if (!user || user.memberships.length === 0) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const membership = user.memberships[0];

    const body = await request.json().catch(() => null);
    const saved = await finishUpload(
      { chapterId: membership.chapterId, userId: session.user.id, kind: 'profile' },
      body?.uploadId,
      typeof body?.fileName === 'string' ? body.fileName : ''
    );

    const profileImage = profileImageUrl(saved.key);
    try {
      // A member has no profile until they save one
      await prisma.profile.upsert({
        where: { membershipId: membership.id },
        create: { membershipId: membership.id, userId: user.id, chapterId: membership.chapterId, profileImage },
        update: { profileImage },
      });
    } catch (error) {
      await deletePhoto(profileImage);
      throw error;
    }
    await deletePhoto(membership.profile?.profileImage);

    return NextResponse.json({ success: true, profileImage });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error uploading profile image:', error);
    return NextResponse.json(
      { error: 'The picture could not be saved. Please try again in a few minutes.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    // Check authentication
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Await params to get the chapterSlug in Next.js 15
    const { chapterSlug } = await params;

    // Get the user and their membership in this chapter
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      include: {
        profiles: {
          where: { chapter: { slug: chapterSlug }, membership: { isActive: true } },
        },
      },
    });

    if (!user || user.profiles.length === 0) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const profile = user.profiles[0];

    // Remove the profile image
    await prisma.profile.update({ where: { id: profile.id }, data: { profileImage: null } });
    await deletePhoto(profile.profileImage);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing profile image:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
