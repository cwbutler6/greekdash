import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { logAuditEntry } from "@/lib/audit";
import { APPROVED_ROLES } from "@/lib/chapter-access";
import { MembershipRole, Prisma } from "@/generated/prisma";
import { personName, recordChange, sentenceCase } from "@/lib/change-history";

export async function POST(request: Request) {
  try {
    const { chapterSlug, action, memberIds, data } = await request.json();
    
    if (!chapterSlug || !action || !memberIds || !Array.isArray(memberIds)) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Check if user has admin access to the chapter
    const { user, membership } = await requireChapterAdmin(chapterSlug);

    // Nobody changes themselves or an owner in bulk, so a chapter can't be
    // locked out by one click. Owners are changed one at a time.
    if (action === 'updateRole' || action === 'deactivate') {
      if (action === 'updateRole' && !['MEMBER', 'ADMIN'].includes(data?.role)) {
        return NextResponse.json(
          { error: "Choose Member or Admin. Owners are changed one at a time." },
          { status: 400 }
        );
      }
      const protectedCount = await prisma.membership.count({
        where: {
          id: { in: memberIds },
          chapterId: membership.chapterId,
          OR: [{ role: MembershipRole.OWNER }, { id: membership.id }],
        },
      });
      if (protectedCount > 0) {
        return NextResponse.json(
          { error: "Take yourself and any owners out of the selection, then try again." },
          { status: 403 }
        );
      }
    }

    if (action === 'updateRole' && data.role !== 'MEMBER') {
      const withoutAccount = await prisma.membership.count({
        where: {
          id: { in: memberIds },
          chapterId: membership.chapterId,
          user: { rosterChapterId: { not: null } },
        },
      });
      if (withoutAccount > 0) {
        return NextResponse.json(
          { error: "Take out anyone who hasn't signed up yet, then try again." },
          { status: 403 }
        );
      }
    }

    const auditMetadata = {
      memberCount: memberIds.length,
      action,
      ...data
    };

    // Who the action applies to, what it changes, and what it is called
    const inChapter = { id: { in: memberIds }, chapterId: membership.chapterId };
    const operations: Record<
      string,
      {
        where: Prisma.MembershipWhereInput;
        data: Prisma.MembershipUpdateManyMutationInput & { deactivatedBy?: string | null };
        auditAction: 'member.role_changed' | 'member.deactivated' | 'member.reactivated';
        verb: string;
      }
    > = {
      updateRole: {
        where: { ...inChapter, isActive: true, role: { in: APPROVED_ROLES } }, // Only update active members
        data: { role: data?.role },
        auditAction: 'member.role_changed',
        verb: 'updated',
      },
      deactivate: {
        where: { ...inChapter, isActive: true },
        data: { isActive: false, deactivatedAt: new Date(), deactivatedBy: user.id },
        auditAction: 'member.deactivated',
        verb: 'deactivated',
      },
      reactivate: {
        where: { ...inChapter, isActive: false },
        data: { isActive: true, deactivatedAt: null, deactivatedBy: null },
        auditAction: 'member.reactivated',
        verb: 'reactivated',
      },
    };
    const operation = Object.hasOwn(operations, action) ? operations[action] : undefined;
    if (!operation) {
      return NextResponse.json(
        { error: "Invalid action specified" },
        { status: 400 }
      );
    }
    const { auditAction } = operation;

    const result = await prisma.$transaction(async (tx) => {
      // Role changes in a chapter run one at a time, so the history names the
      // role each person really had
      await tx.$queryRaw`SELECT "id" FROM "Chapter" WHERE "id" = ${membership.chapterId} FOR UPDATE`;
      const members = await tx.membership.findMany({
        where: operation.where,
        select: { id: true, role: true, user: { select: { name: true, email: true } } },
      });
      const updated = await tx.membership.updateMany({ where: operation.where, data: operation.data });

      const changed = action === 'updateRole' ? members.filter((member) => member.role !== data.role) : members;
      if (changed.length > 0) {
        const people = `${changed.length} ${changed.length === 1 ? 'member' : 'members'}`;
        await recordChange(tx, {
          chapterId: membership.chapterId,
          actor: { userId: user.id },
          action: action === 'updateRole' ? 'role.changed' : `role.${operation.verb}`,
          recordId: changed.length === 1 ? changed[0].id : undefined,
          summary: action === 'updateRole'
            ? `Changed the role of ${people}`
            : `${sentenceCase(operation.verb)} ${people}`,
          changes: action === 'updateRole'
            ? changed.map((member) => ({
                field: personName(member.user),
                from: sentenceCase(member.role),
                to: sentenceCase(data.role),
              }))
            : [{ field: 'Members', from: null, to: changed.map((member) => personName(member.user)).join(', ') }],
        });
      }
      return updated;
    });

    // Log the bulk operation
    await logAuditEntry({
      action: auditAction,
      targetType: 'chapter',
      targetId: membership.chapterId,
      userId: user.id,
      chapterId: membership.chapterId,
      metadata: auditMetadata,
    });

    return NextResponse.json({
      success: true,
      updatedCount: result.count,
      message: `${result.count} ${result.count === 1 ? 'member' : 'members'} ${operation.verb}`,
    });
  } catch (error) {
    console.error('Error in bulk member operation:', error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}