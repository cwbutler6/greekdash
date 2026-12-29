import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { ACTIVE_MEMBER } from "@/lib/chapter-access";

const renameSchema = z.object({
  name: z.string().trim().min(1, 'Enter a file name').max(255, 'That file name is too long'),
});

// PATCH: rename a file. Only the displayed name changes, not where it is stored.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; fileId: string }> }
) {
  try {
    const { chapterSlug, fileId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_MEMBER },
    });
    if (!membership) {
      return NextResponse.json({ error: 'You do not have access to this chapter' }, { status: 403 });
    }

    const file = await prisma.file.findFirst({
      where: { id: fileId, chapterId: membership.chapterId },
    });
    if (!file) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    // Same rule as deleting: the uploader or a chapter admin
    const isAdmin = membership.role === 'ADMIN' || membership.role === 'OWNER';
    if (!isAdmin && file.uploaderId !== session.user.id) {
      return NextResponse.json({ error: 'You do not have permission to rename this file' }, { status: 403 });
    }

    const parsed = renameSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    const updated = await prisma.file.update({
      where: { id: file.id },
      data: { name: parsed.data.name },
    });

    await prisma.auditLog.create({
      data: {
        action: 'RENAME_FILE',
        targetType: 'FILE',
        targetId: file.id,
        userId: session.user.id,
        chapterId: membership.chapterId,
        metadata: { from: file.name, to: updated.name },
      },
    });

    return NextResponse.json({ file: updated });
  } catch (error) {
    console.error('Rename error:', error);
    return NextResponse.json({ error: 'An error occurred while renaming the file' }, { status: 500 });
  }
}
