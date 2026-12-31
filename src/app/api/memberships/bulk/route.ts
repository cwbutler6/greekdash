import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { logAuditEntry } from "@/lib/audit";
import { APPROVED_ROLES } from "@/lib/chapter-access";
import { MembershipRole } from "@/generated/prisma";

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

    let result;
    let auditAction;
    const auditMetadata = {
      memberCount: memberIds.length,
      action,
      ...data
    };

    switch (action) {
      case 'updateRole':
        result = await prisma.membership.updateMany({
          where: {
            id: { in: memberIds },
            chapterId: membership.chapterId,
            isActive: true, // Only update active members
            role: { in: APPROVED_ROLES },
          },
          data: {
            role: data.role,
          },
        });
        auditAction = 'member.role_changed';
        break;

      case 'deactivate':
        result = await prisma.membership.updateMany({
          where: {
            id: { in: memberIds },
            chapterId: membership.chapterId,
            isActive: true,
          },
          data: {
            isActive: false,
            deactivatedAt: new Date(),
            deactivatedBy: user.id,
          },
        });
        auditAction = 'member.deactivated';
        break;

      case 'reactivate':
        result = await prisma.membership.updateMany({
          where: {
            id: { in: memberIds },
            chapterId: membership.chapterId,
            isActive: false,
          },
          data: {
            isActive: true,
            deactivatedAt: null,
            deactivatedBy: null,
          },
        });
        auditAction = 'member.reactivated';
        break;

      default:
        return NextResponse.json(
          { error: "Invalid action specified" },
          { status: 400 }
        );
    }

    // Log the bulk operation
    await logAuditEntry({
      action: auditAction as 'member.role_changed' | 'member.deactivated' | 'member.reactivated',
      targetType: 'chapter',
      targetId: membership.chapterId,
      userId: user.id,
      chapterId: membership.chapterId,
      metadata: auditMetadata,
    });

    return NextResponse.json({
      success: true,
      updatedCount: result.count,
      message: `${result.count} ${result.count === 1 ? 'member' : 'members'} ${{ updateRole: 'updated', deactivate: 'deactivated', reactivate: 'reactivated' }[action as string]}`,
    });
  } catch (error) {
    console.error('Error in bulk member operation:', error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}