import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { saveChapterFile, UploadError } from '@/lib/storage/uploads';
import { prisma } from '@/lib/db';
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { normalizeFolder } from '@/lib/folder-path';

/** Last step of an upload: the browser has already sent the file to storage. */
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
    
    // Find chapter by slug to get ID
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
    });
    
    if (!chapter) {
      return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
    }
    
    // Check if user is a member of this chapter
    const membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        ...ACTIVE_MEMBER,
        chapterId: chapter.id,
      },
    });
    
    if (!membership) {
      return NextResponse.json(
        { error: 'You do not have access to this chapter' },
        { status: 403 }
      );
    }
    
    const body = await request.json().catch(() => null);
    const uploadedFile = await saveChapterFile(
      { chapterId: chapter.id, userId: session.user.id, kind: 'file' },
      {
        uploadId: body?.uploadId,
        fileName: body?.fileName,
        folder: normalizeFolder(typeof body?.folderPath === 'string' ? body.folderPath : ''),
      }
    );

    await prisma.auditLog
      .create({
        data: {
          action: 'UPLOAD_FILE',
          targetType: 'FILE',
          targetId: uploadedFile.id,
          userId: session.user.id,
          chapterId: chapter.id,
          metadata: { fileName: uploadedFile.name, path: uploadedFile.displayPath, fileSize: uploadedFile.size },
        },
      })
      .catch((error) => console.error('Upload saved but not logged:', error));
    
    return NextResponse.json({
      message: 'File uploaded successfully',
      file: uploadedFile,
    });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Upload error:', error);
    
    return NextResponse.json(
      { error: 'An error occurred while uploading the file' },
      { status: 500 }
    );
  }
}
