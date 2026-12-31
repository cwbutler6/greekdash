import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/mail';
import { memberEmail } from '@/lib/dues-emails';
import { formatCurrency, formatDate } from '@/lib/utils/format';
import { ACTIVE_ADMIN } from "@/lib/chapter-access";

const reminderSchema = z.object({
  notes: z.string().max(1000, 'Keep the message under 1,000 characters').optional(),
});

// POST: email a member about dues they still owe
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; paymentId: string }> }
) {
  try {
    const { chapterSlug, paymentId } = await params;

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        chapter: { slug: chapterSlug },
        ...ACTIVE_ADMIN,
      },
      include: { chapter: true },
    });
    if (!membership) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const parsed = reminderSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    const payment = await prisma.duesPayment.findFirst({
      where: { id: paymentId, chapterId: membership.chapterId },
      include: { user: true, duesPlan: true },
    });
    if (!payment) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }
    if (payment.status === 'PAID' || payment.status === 'WAIVED') {
      return NextResponse.json({ error: 'These dues are already settled' }, { status: 400 });
    }
    const to = memberEmail(payment.user);
    if (!to) {
      return NextResponse.json({ error: 'This member has no email address' }, { status: 400 });
    }

    const result = await sendEmail(to, 'duesReminder', {
      memberName: payment.user.name || undefined,
      chapterName: membership.chapter.name,
      dues: [{
        planName: payment.duesPlan.name,
        formattedAmount: formatCurrency(payment.amount),
        // Due dates are picked as a day and stored in UTC
        dueDate: formatDate(payment.dueDate, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }),
      }],
      note: parsed.data.notes,
    });
    if (!result.success) {
      return NextResponse.json({ error: "The reminder email didn't send. Please try again." }, { status: 502 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error sending dues reminder:', error);
    return NextResponse.json({ error: 'Failed to send reminder' }, { status: 500 });
  }
}
