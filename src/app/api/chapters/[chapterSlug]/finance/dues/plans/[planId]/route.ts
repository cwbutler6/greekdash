import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { ACTIVE_ADMIN } from "@/lib/chapter-access";
import { listChanges, recordChange } from "@/lib/change-history";
import { formatCurrency } from "@/lib/utils/format";

// Validation schema for updating a dues plan
const duesPlanUpdateSchema = z.object({
  name: z.string().min(1, 'Name is required').optional(),
  description: z.string().optional().nullable(),
  amount: z.number().positive('Amount must be positive').optional(),
  frequency: z.enum(['ONE_TIME', 'MONTHLY', 'QUARTERLY', 'SEMESTER', 'ANNUAL']).optional(),
  isActive: z.boolean().optional(),
  applyToNewMembers: z.boolean().optional(),
});

// Helper function to check admin access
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; planId: string }> }
) {
  try {
    const { chapterSlug, planId } = await params;
    
    // Authentication check
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = await checkAdminAccess(chapterSlug, session.user.email);
    if (!access) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Get the dues plan
    const duesPlan = await prisma.duesPlan.findFirst({
      where: {
        id: planId,
        chapterId: access.chapter.id
      }
    });

    if (!duesPlan) {
      return NextResponse.json({ error: 'Dues plan not found' }, { status: 404 });
    }

    return NextResponse.json(duesPlan);
  } catch (error) {
    console.error('Error fetching dues plan:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dues plan' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; planId: string }> }
) {
  try {
    const { chapterSlug, planId } = await params;
    
    // Authentication check
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = await checkAdminAccess(chapterSlug, session.user.email);
    if (!access) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Check if the dues plan exists and belongs to this chapter
    const existingPlan = await prisma.duesPlan.findFirst({
      where: {
        id: planId,
        chapterId: access.chapter.id
      }
    });

    if (!existingPlan) {
      return NextResponse.json({ error: 'Dues plan not found' }, { status: 404 });
    }

    // Parse and validate request body
    const body = await request.json();
    const validationResult = duesPlanUpdateSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: validationResult.error.format() },
        { status: 400 }
      );
    }

    // Update the dues plan
    const updatedPlan = await prisma.$transaction(async (tx) => {
      // Hold the row, so "before" is still true when the change is saved
      await tx.$queryRaw`SELECT "id" FROM "DuesPlan" WHERE "id" = ${planId} FOR UPDATE`;
      const before = await tx.duesPlan.findUniqueOrThrow({ where: { id: planId } });
      const updated = await tx.duesPlan.update({
        where: { id: planId },
        data: validationResult.data
      });
      const changes = listChanges(before, updated, {
        name: ["Name", "text"],
        amount: ["Amount", "money"],
        frequency: ["How often", "choice"],
        isActive: ["Active", "yesNo"],
        applyToNewMembers: ["Given to new members", "yesNo"],
        description: ["Description", "text"],
      });
      if (changes.length > 0) {
        await recordChange(tx, {
          chapterId: access.chapter.id,
          actor: { userId: access.user.id },
          action: "dues.plan_updated",
          recordId: planId,
          summary: `Changed dues plan "${updated.name}"`,
          changes,
        });
      }
      return updated;
    });

    return NextResponse.json(updatedPlan);
  } catch (error) {
    console.error('Error updating dues plan:', error);
    return NextResponse.json(
      { error: 'Failed to update dues plan' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; planId: string }> }
) {
  try {
    const { chapterSlug, planId } = await params;
    
    // Authentication check
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = await checkAdminAccess(chapterSlug, session.user.email);
    if (!access) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Check if the dues plan exists and belongs to this chapter
    const existingPlan = await prisma.duesPlan.findFirst({
      where: {
        id: planId,
        chapterId: access.chapter.id
      }
    });

    if (!existingPlan) {
      return NextResponse.json({ error: 'Dues plan not found' }, { status: 404 });
    }

    // Deleting a plan would also delete its dues payments, including paid ones
    const paymentCount = await prisma.duesPayment.count({ where: { duesPlanId: planId } });
    if (paymentCount > 0) {
      return NextResponse.json(
        { error: "This plan already has dues assigned, so it can't be deleted. Edit the plan and turn it off instead." },
        { status: 409 }
      );
    }

    // Delete the dues plan
    await prisma.$transaction(async (tx) => {
      const deleted = await tx.duesPlan.delete({ where: { id: planId } });
      await recordChange(tx, {
        chapterId: access.chapter.id,
        actor: { userId: access.user.id },
        action: "dues.plan_deleted",
        recordId: planId,
        summary: `Deleted dues plan "${deleted.name}" (${formatCurrency(deleted.amount)})`,
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting dues plan:', error);
    return NextResponse.json(
      { error: 'Failed to delete dues plan' },
      { status: 500 }
    );
  }
}
