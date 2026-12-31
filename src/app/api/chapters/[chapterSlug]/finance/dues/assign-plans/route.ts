import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireChapterAdmin } from '@/lib/auth';
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { personName, recordChange } from "@/lib/change-history";

const assignPlansSchema = z.object({
  duesPlanId: z.string(),
  assignmentType: z.enum(['individual', 'role', 'all']),
  memberIds: z.array(z.string()).optional(),
  roles: z.array(z.enum(['MEMBER', 'ADMIN', 'OWNER'])).optional(),
  notes: z.string().optional(),
});

export async function POST(
  request: NextRequest, 
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const body = await request.json();
    
    // Auth check
    const { membership } = await requireChapterAdmin(chapterSlug);
    if (!membership) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const validatedData = assignPlansSchema.parse(body);
    const { duesPlanId, assignmentType, memberIds, roles, notes } = validatedData;

    const plan = await prisma.duesPlan.findFirst({
      where: { id: duesPlanId, chapterId: membership.chapterId },
      select: { name: true },
    });
    if (!plan) {
      return NextResponse.json({ error: 'Dues plan not found' }, { status: 404 });
    }

    // Get target members based on assignment type
    let targetMembers;
    
    if (assignmentType === 'all') {
      targetMembers = await prisma.membership.findMany({
        where: { chapterId: membership.chapterId, ...ACTIVE_MEMBER },
        include: { user: true },
      });
    } else if (assignmentType === 'role') {
      targetMembers = await prisma.membership.findMany({
        where: {
          chapterId: membership.chapterId,
          isActive: true,
          role: { in: roles },
        },
        include: { user: true },
      });
    } else {
      targetMembers = await prisma.membership.findMany({
        where: {
          chapterId: membership.chapterId,
          userId: { in: memberIds },
          ...ACTIVE_MEMBER,
        },
        include: { user: true },
      });
    }

    // Create plan assignments
    const assignments = await prisma.$transaction(async (tx) => {
      // Two writes however many members there are, so a big chapter can't run out of time
      const where = {
        duesPlanId,
        chapterId: membership.chapterId,
        userId: { in: targetMembers.map((member) => member.userId) },
      };
      await tx.duesPlanAssignment.updateMany({
        where,
        data: { isActive: true, assignedBy: membership.userId, notes },
      });
      await tx.duesPlanAssignment.createMany({
        data: targetMembers.map((member) => ({
          duesPlanId,
          userId: member.userId,
          chapterId: membership.chapterId,
          assignedBy: membership.userId,
          notes,
        })),
        skipDuplicates: true,
      });
      const saved = await tx.duesPlanAssignment.findMany({ where });
      if (saved.length > 0) {
        await recordChange(tx, {
          chapterId: membership.chapterId,
          actor: { userId: membership.userId },
          action: "dues.plan_assigned",
          recordId: duesPlanId,
          summary: `Put ${saved.length} ${saved.length === 1 ? "member" : "members"} on dues plan "${plan.name}"`,
          changes: [{ field: "Members", from: null, to: targetMembers.map((member) => personName(member.user)).join(", ") }],
          note: notes,
        });
      }
      return saved;
    });

    return NextResponse.json({
      success: true,
      assignedCount: assignments.length,
      assignments,
    });
  } catch (error) {
    console.error('Error assigning plans:', error);
    return NextResponse.json(
      { error: 'Failed to assign plans' },
      { status: 500 }
    );
  }
}