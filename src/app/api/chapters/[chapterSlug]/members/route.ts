import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { APPROVED_ROLES } from "@/lib/chapter-access";
import { withProfileImageSrc } from "@/lib/profile-images";
import { withApiLogging } from "@/lib/api-logger";
import { logAuditEntry } from "@/lib/audit";
import { addPeople } from "@/lib/roster-people";
import { rosterPersonSchema } from "@/lib/member-import";

// API route to get all members of a chapter
export const GET = withApiLogging(async (
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) => {
  const { chapterSlug } = await params;
  const url = new URL(request.url);
  const includeInactive = url.searchParams.get('includeInactive') === 'true';
  
  // Check if user has admin access to the chapter
  await requireChapterAdmin(chapterSlug);

  // Get all members of the chapter
  const members = await prisma.membership.findMany({
    where: {
      chapter: { slug: chapterSlug },
      role: { in: APPROVED_ROLES }, // People waiting for approval have their own page
      ...(includeInactive ? {} : { isActive: true }),
    },
    include: {
      user: true,
      profile: true,
      deactivatedByUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: [
      { isActive: 'desc' }, // Active members first
      { user: { name: 'asc' } },
    ],
  });

  return NextResponse.json({ members: members.map(withProfileImageSrc) });
}, 'chapters/[chapterSlug]/members');

// API route to add one person by hand. They need no account, and no email goes out.
export const POST = withApiLogging(async (
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) => {
  const { chapterSlug } = await params;
  const { user, membership } = await requireChapterAdmin(chapterSlug);

  const body = await request.json().catch(() => null);
  const parsed = rosterPersonSchema.safeParse(body?.person);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const { reviewed: [row], membershipIds, addedCount, duesGiven } = await addPeople(
    membership.chapterId,
    [{ line: 1, person: body.person, allowSameName: body.allowSameName === true }],
    { giveDues: body.giveDues === true, actorId: user.id }
  );
  if (addedCount === 0) {
    return NextResponse.json({ error: row.reason, sameName: row.status === "check" }, { status: 409 });
  }

  await logAuditEntry({
    userId: user.id,
    chapterId: membership.chapterId,
    action: "member.added",
    targetType: "membership",
    targetId: membershipIds[0],
    metadata: { targetUserName: row.name, targetUserEmail: row.email },
  });
  return NextResponse.json({ membershipId: membershipIds[0], duesGiven }, { status: 201 });
}, 'chapters/[chapterSlug]/members');
