import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ACTIVE_ADMIN, ACTIVE_MEMBER } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { isUploadKind, UPLOAD_RULES } from "@/lib/storage/upload-rules";
import { startUpload, UploadError } from "@/lib/storage/uploads";

/** Step one of an upload: gives the browser an address to send one file to. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ chapterSlug: string }> }) {
  try {
    const { chapterSlug } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => null);
    if (!isUploadKind(body?.kind)) return NextResponse.json({ error: "Unknown upload" }, { status: 400 });

    const membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        chapter: { slug: chapterSlug },
        ...(UPLOAD_RULES[body.kind as keyof typeof UPLOAD_RULES].adminOnly ? ACTIVE_ADMIN : ACTIVE_MEMBER),
      },
      select: { chapterId: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "You do not have access to this chapter" }, { status: 403 });
    }

    const upload = await startUpload(
      { chapterId: membership.chapterId, userId: session.user.id, kind: body.kind },
      { size: body.size, contentType: typeof body.contentType === "string" ? body.contentType : "" }
    );
    return NextResponse.json(upload);
  } catch (error) {
    if (error instanceof UploadError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Could not start an upload:", error);
    return NextResponse.json({ error: "The upload could not start. Please try again." }, { status: 500 });
  }
}
