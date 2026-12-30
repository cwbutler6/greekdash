import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { MembershipRole } from '@/generated/prisma';
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { saveChapterFile, UploadError } from '@/lib/storage/uploads';
import { chapterImageUrl } from "@/lib/chapter-images";

/**
 * POST handler for uploading gallery images
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Find chapter by slug
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
    });
    
    if (!chapter) {
      return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
    }
    
    // Check admin permissions
    const membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        ...ACTIVE_MEMBER,
        chapterId: chapter.id,
      },
    });
    
    if (!membership || (membership.role !== MembershipRole.ADMIN && membership.role !== MembershipRole.OWNER)) {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403 }
      );
    }
    
    const body = await request.json().catch(() => null);
    const saved = await saveChapterFile(
      { chapterId: chapter.id, userId: session.user.id, kind: 'gallery' },
      { uploadId: body?.uploadId, fileName: body?.fileName, folder: '/gallery' }
    );
    
    // Create gallery image record
    const galleryImage = await prisma.galleryImage.create({
      data: {
        url: chapterImageUrl(saved.path),
        caption: typeof body?.caption === 'string' && body.caption ? body.caption : null,
        chapterId: chapter.id,
      },
    });
    
    return NextResponse.json(galleryImage, { status: 201 });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error uploading gallery image:', error);
    return NextResponse.json(
      { error: 'Failed to upload image' },
      { status: 500 }
    );
  }
}