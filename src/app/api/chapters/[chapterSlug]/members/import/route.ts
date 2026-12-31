import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { withApiLogging } from "@/lib/api-logger";
import { logAuditEntry } from "@/lib/audit";
import { MAX_IMPORT_ROWS, reviewRows } from "@/lib/member-import";
import { addPeople, getKnownMembers } from "@/lib/roster-people";

// Only the shape. What each row says is checked row by row, so one bad row
// doesn't stop the rest.
const cell = z.string().max(1000).nullish();
const importSchema = z.object({
  // True shows what would happen and saves nothing
  preview: z.boolean(),
  giveDues: z.boolean().default(false),
  rows: z
    .array(
      z.object({
        line: z.number().int().positive(),
        allowSameName: z.boolean().optional(),
        person: z.object({
          name: z.string().max(1000),
          email: cell,
          phone: cell,
          gradYear: cell,
          major: cell,
          lineName: cell,
        }),
      })
    )
    .min(1, "There is nobody in this list")
    .max(MAX_IMPORT_ROWS, `Import up to ${MAX_IMPORT_ROWS} people at a time`),
});

// API route to add a list of people from a spreadsheet. No email goes out.
export const POST = withApiLogging(async (
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) => {
  const { chapterSlug } = await params;
  const { user, membership } = await requireChapterAdmin(chapterSlug);
  const { chapterId } = membership;

  const parsed = importSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { rows, preview, giveDues } = parsed.data;

  if (preview) {
    const reviewed = reviewRows(rows, await getKnownMembers(prisma, chapterId));
    return NextResponse.json({
      rows: reviewed.map(({ line, status, reason, name, email }) => ({ line, status, reason, name, email })),
    });
  }

  const { addedCount, duesGiven } = await addPeople(chapterId, rows, { giveDues, actorId: user.id });
  if (addedCount > 0) {
    await logAuditEntry({
      userId: user.id,
      chapterId,
      action: "member.imported",
      targetType: "chapter",
      targetId: chapterId,
      metadata: { memberCount: addedCount },
    });
  }
  return NextResponse.json({ addedCount, skippedCount: rows.length - addedCount, duesGiven });
}, 'chapters/[chapterSlug]/members/import');
