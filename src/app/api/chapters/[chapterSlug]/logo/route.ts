import { NextRequest, NextResponse } from 'next/server';
import { requireChapterAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { deleteChapterImageFile } from '@/lib/storage/chapter-image-files';
import { saveChapterFile, UploadError } from '@/lib/storage/uploads';
import { chapterImageUrl } from '@/lib/chapter-images';

interface RouteParams {
  params: Promise<{ chapterSlug: string }>;
}

// Upload chapter logo
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { chapterSlug } = await params;
    const { user, chapter } = await requireChapterAdmin(chapterSlug);

    const body = await request.json().catch(() => null);
    const saved = await saveChapterFile(
      { chapterId: chapter.id, userId: user.id, kind: 'logo' },
      { uploadId: body?.uploadId, fileName: body?.fileName, folder: '/logos' }
    );

    const previous = await prisma.chapter.findUnique({
      where: { id: chapter.id },
      select: { logoUrl: true },
    });
    const updatedChapter = await prisma.chapter.update({
      where: { id: chapter.id },
      data: { logoUrl: chapterImageUrl(saved.path) },
      select: { logoUrl: true },
    });
    await deleteChapterImageFile(chapter.id, previous?.logoUrl ?? null);

    return NextResponse.json({
      logoUrl: updatedChapter.logoUrl,
      message: 'Logo uploaded successfully',
    });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Logo upload error:', error);
    return NextResponse.json(
      { error: 'Failed to upload logo' },
      { status: 500 }
    );
  }
}

// Delete chapter logo
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { chapterSlug } = await params;
    const { chapter } = await requireChapterAdmin(chapterSlug);

    const previous = await prisma.chapter.findUnique({
      where: { id: chapter.id },
      select: { logoUrl: true },
    });

    // Update chapter to remove logo URL
    await prisma.chapter.update({
      where: { id: chapter.id },
      data: { logoUrl: null },
    });
    await deleteChapterImageFile(chapter.id, previous?.logoUrl ?? null);

    return NextResponse.json({
      message: 'Logo removed successfully',
    });
  } catch (error) {
    console.error('Logo deletion error:', error);
    return NextResponse.json(
      { error: 'Failed to remove logo' },
      { status: 500 }
    );
  }
}