import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { logAuditEntry } from '@/lib/audit';
import { ACTIVE_ADMIN } from '@/lib/chapter-access';

const settingsSchema = z.object({
  duesRemindersEnabled: z.boolean().optional(),
  duesReceiptsEnabled: z.boolean().optional(),
});

// PATCH: turn a chapter's automatic dues emails on or off
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_ADMIN },
      select: { chapterId: true },
    });
    if (!membership) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const parsed = settingsSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
    }

    const settings = await prisma.chapter.update({
      where: { id: membership.chapterId },
      data: parsed.data,
      select: { duesRemindersEnabled: true, duesReceiptsEnabled: true },
    });
    await logAuditEntry({
      userId: session.user.id,
      chapterId: membership.chapterId,
      action: 'chapter.settings_updated',
      targetType: 'chapter',
      targetId: membership.chapterId,
      metadata: parsed.data,
    });

    return NextResponse.json(settings);
  } catch (error) {
    console.error('Error saving dues email settings:', error);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}
