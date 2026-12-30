import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { headObject, signedDownloadUrl } from '@/lib/storage';
import { prisma } from '@/lib/db';
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
const DOWNLOAD_EXPIRY = 120; // 2 minutes in seconds

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; fileId: string }> }
) {
  try {
    const { chapterSlug, fileId } = await params;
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
    
    // Get the file from the database
    const file = await prisma.file.findUnique({
      where: { 
        id: fileId,
        chapterId: chapter.id, // Ensure file belongs to the chapter
      },
    });
    
    if (!file) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
    
    if (!(await headObject(file.path))) {
      return NextResponse.json({ error: 'This file is missing from storage' }, { status: 404 });
    }

    return NextResponse.json({ url: await signedDownloadUrl(file.path, DOWNLOAD_EXPIRY, file.name) });
  } catch (error) {
    console.error('Download error:', error);
    return NextResponse.json(
      { error: 'An error occurred while generating download link' },
      { status: 500 }
    );
  }
}