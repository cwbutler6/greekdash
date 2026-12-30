import { NextRequest, NextResponse } from 'next/server';
import { requireChapterAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { uploadFile } from '@/lib/supabase/server/uploadFile';
import { deleteChapterImageFile, isStorageFull, STORAGE_FULL_ERROR } from '@/lib/supabase/server/chapter-image-files';
import { chapterImageUrl, LOGO_TYPES, IMAGE_TYPES_ERROR } from '@/lib/chapter-images';

interface RouteParams {
  params: Promise<{ chapterSlug: string }>;
}

// Upload chapter logo
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { chapterSlug } = await params;
    const { user, chapter } = await requireChapterAdmin(chapterSlug);

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!LOGO_TYPES.includes(file.type)) {
      return NextResponse.json({ error: IMAGE_TYPES_ERROR }, { status: 400 });
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File size must be less than 5MB' },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload to Supabase
    const uploadResult = await uploadFile({
      chapterId: chapter.id,
      uploaderId: user.id,
      fileName: file.name,
      mimeType: file.type,
      fileBuffer: buffer,
      fileSize: file.size,
      folderPath: '/logos',
    });

    const previous = await prisma.chapter.findUnique({
      where: { id: chapter.id },
      select: { logoUrl: true },
    });
    const updatedChapter = await prisma.chapter.update({
      where: { id: chapter.id },
      data: { logoUrl: chapterImageUrl(uploadResult.path) },
      select: { logoUrl: true },
    });
    await deleteChapterImageFile(chapter.id, previous?.logoUrl ?? null);

    return NextResponse.json({
      logoUrl: updatedChapter.logoUrl,
      message: 'Logo uploaded successfully',
    });
  } catch (error) {
    if (isStorageFull(error)) {
      return NextResponse.json({ error: STORAGE_FULL_ERROR }, { status: 402 });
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