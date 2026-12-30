import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { authOptions } from '@/lib/auth-options';
import { ACTIVE_MEMBER } from '@/lib/chapter-access';
import { sendEmail } from '@/lib/mail';

const messageSchema = z.object({
  chapterSlug: z.string().min(1),
  membershipId: z.string().min(1),
  subject: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(5000),
});

// Emails one member from the chapter directory
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized access' }, { status: 401 });
    }

    const parsed = messageSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Please fill in a subject and a message' }, { status: 400 });
    }
    const { chapterSlug, membershipId, subject, message } = parsed.data;

    const sender = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_MEMBER },
      select: { chapter: { select: { id: true, name: true } }, user: { select: { name: true, email: true } } },
    });
    if (!sender) {
      return NextResponse.json({ error: 'You are not a member of this chapter' }, { status: 403 });
    }

    const recipient = await prisma.membership.findFirst({
      where: { id: membershipId, chapterId: sender.chapter.id, ...ACTIVE_MEMBER },
      select: { user: { select: { email: true } } },
    });
    const to = recipient?.user.email;
    if (!to) {
      return NextResponse.json({ error: 'That member could not be found' }, { status: 404 });
    }

    const result = await sendEmail(
      to,
      'memberMessage',
      { chapterName: sender.chapter.name, subject, message, senderName: sender.user.name || sender.user.email || 'A member' },
      { replyTo: sender.user.email ?? undefined }
    );
    if (!result.success) {
      return NextResponse.json({ error: 'The email could not be sent. Please try again in a few minutes.' }, { status: 502 });
    }

    // The email is out, so a problem with the record must not read as a failed send
    await prisma.messageLog
      .create({
        data: {
          messageId: result.info?.id || crypto.randomUUID(),
          type: 'EMAIL',
          recipient: to,
          content: message,
          status: 'sent',
          chapterId: sender.chapter.id,
        },
      })
      .catch((error) => console.error('Message sent but not recorded:', error));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error sending message:', error);
    return NextResponse.json({ error: 'Failed to send the message' }, { status: 500 });
  }
}
