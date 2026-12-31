import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { financeService } from '@/lib/services/finance-service';
import { sendDuesReceipt } from '@/lib/dues-emails';
import { ACTIVE_ADMIN } from "@/lib/chapter-access";
import { closeDuesCheckout, closeLateCheckout } from "@/lib/dues-checkout";

// Schema for updating payment status
const updateStatusSchema = z.object({
  status: z.enum(['PENDING', 'PAID', 'WAIVED', 'OVERDUE']),
  notes: z.string().optional(),
});

async function checkAdminAccess(chapterSlug: string, userEmail: string) {
  // Get user and check admin status
  const user = await prisma.user.findUnique({
    where: { email: userEmail },
    include: {
      memberships: {
        where: { 
          chapter: { slug: chapterSlug },
          ...ACTIVE_ADMIN,
        }
      }
    }
  });

  if (!user || user.memberships.length === 0) {
    return null;
  }

  // Get chapter
  const chapter = await prisma.chapter.findUnique({
    where: { slug: chapterSlug }
  });

  if (!chapter) {
    return null;
  }

  return { user, chapter };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; paymentId: string }> }
) {
  try {
    const { chapterSlug, paymentId } = await params;
    
    // Authentication check
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = await checkAdminAccess(chapterSlug, session.user.email);
    if (!access) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Parse and validate request body
    const body = await request.json();
    const validationResult = updateStatusSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: validationResult.error.format() },
        { status: 400 }
      );
    }

    const { status, notes } = validationResult.data;

    const mustWait = await closeDuesCheckout(paymentId, access.chapter.id);
    if (mustWait) return NextResponse.json({ error: mustWait }, { status: 409 });

    const updatedPayment = await financeService.setDuesStatus(
      paymentId,
      access.chapter.id,
      status,
      notes,
      { userId: access.user.id }
    );

    if (!updatedPayment) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }

    await closeLateCheckout(updatedPayment);

    if (status === 'PAID') {
      return NextResponse.json({ ...updatedPayment, receipt: await sendDuesReceipt(paymentId) });
    }
    return NextResponse.json(updatedPayment);
  } catch (error) {
    console.error('Error updating payment status:', error);
    return NextResponse.json(
      { error: 'Failed to update payment status' },
      { status: 500 }
    );
  }
}
