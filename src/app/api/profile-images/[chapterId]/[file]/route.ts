import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { imageNotFound, isImageAddress, showImage } from "@/lib/storage/show-image";

/** Shows a member's profile photo to the active members of the same chapter. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chapterId: string; file: string }> }
) {
  const { chapterId, file } = await params;
  if (!isImageAddress(chapterId, file)) return imageNotFound();

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id, chapterId, ...ACTIVE_MEMBER },
    select: { id: true },
  });
  if (!membership) return imageNotFound();

  return showImage(`profiles/${chapterId}/${file}`, "private, max-age=3600");
}
