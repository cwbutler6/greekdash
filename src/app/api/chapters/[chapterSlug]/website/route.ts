import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma";
import { logAuditEntry } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { isChapterAdmin } from "@/lib/chapter-access";
import { siteContentSchema } from "@/lib/chapter-site/content";
import { prisma } from "@/lib/db";

type Context = { params: Promise<{ chapterSlug: string }> };

const saveSchema = z.object({
  content: siteContentSchema,
  /** The version this edit started from. 0 when there was no website yet. */
  version: z.number().int().min(0),
  publish: z.boolean().default(false),
});

const CHANGED_ELSEWHERE =
  "Someone else changed the website while you were editing. Copy anything you want to keep, then reload this page.";

const problem = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The chapter and officer behind a request, or the answer to send back when they may not do this. */
async function officerOf(chapterSlug: string) {
  const user = await getCurrentUser();
  if (!user) return { refusal: problem("Please sign in again", 401) };
  const chapter = await prisma.chapter.findUnique({ where: { slug: chapterSlug }, select: { id: true } });
  if (!chapter || !(await isChapterAdmin(user.id, chapter.id))) {
    return { refusal: problem("Only chapter admins can change the website", 403) };
  }
  return { userId: user.id, chapterId: chapter.id };
}

/** Saves the draft and, when asked to, publishes that same draft. */
export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const officer = await officerOf((await params).chapterSlug);
    if (officer.refusal) return officer.refusal;
    const { userId, chapterId } = officer;

    const parsed = saveSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return problem(parsed.error.issues[0].message, 400);
    const { content, version, publish } = parsed.data;

    // A photo has to be in this chapter's own gallery
    const used = [content.coverPhotoId, ...content.photoIds, ...content.officers.map((o) => o.photoId)];
    const ids = [...new Set(used.filter((id): id is string => !!id))];
    const known = new Set(
      ids.length
        ? (await prisma.galleryImage.findMany({ where: { chapterId, id: { in: ids } }, select: { id: true } })).map((p) => p.id)
        : []
    );
    const keep = (id: string | null) => (id && known.has(id) ? id : null);
    const saved = {
      ...content,
      coverPhotoId: keep(content.coverPhotoId),
      officers: content.officers.map((o) => ({ ...o, photoId: keep(o.photoId) })),
      photoIds: [...new Set(content.photoIds)].filter((id) => known.has(id)),
    };

    const data = { draft: saved, ...(publish && { published: saved, publishedAt: new Date() }) };
    if (version === 0) {
      try {
        await prisma.chapterWebsite.create({ data: { chapterId, ...data } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          return problem(CHANGED_ELSEWHERE, 409);
        }
        throw error;
      }
    } else {
      const { count } = await prisma.chapterWebsite.updateMany({
        where: { chapterId, version },
        data: { ...data, version: { increment: 1 } },
      });
      if (count === 0) return problem(CHANGED_ELSEWHERE, 409);
    }

    if (publish) {
      await logAuditEntry({ userId, chapterId, action: "website.published", targetType: "chapter", targetId: chapterId });
    }
    return NextResponse.json({ content: saved, version: version + 1 });
  } catch (error) {
    console.error("Error saving the chapter website:", error);
    return problem("Could not save the website. Please try again.", 500);
  }
}

/** Takes the website down. The draft stays, so it can be published again. */
export async function DELETE(_request: NextRequest, { params }: Context) {
  try {
    const officer = await officerOf((await params).chapterSlug);
    if (officer.refusal) return officer.refusal;
    const { userId, chapterId } = officer;

    const { count } = await prisma.chapterWebsite.updateMany({
      where: { chapterId, publishedAt: { not: null } },
      data: { published: Prisma.DbNull, publishedAt: null },
    });
    if (count > 0) {
      await logAuditEntry({ userId, chapterId, action: "website.unpublished", targetType: "chapter", targetId: chapterId });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error taking the chapter website down:", error);
    return problem("Could not take the website down. Please try again.", 500);
  }
}
