import { prisma } from "@/lib/db";
import { imageNotFound, isImageAddress, showImage } from "@/lib/storage/show-image";

/** Shows a chapter's logo or a gallery photo to anyone. Every other stored file is refused. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chapterId: string; file: string }> }
) {
  const { chapterId, file } = await params;
  if (!isImageAddress(chapterId, file)) return imageNotFound();
  const path = `${chapterId}/${file}`;

  const [logo, photo] = await Promise.all([
    prisma.chapter.findFirst({ where: { id: chapterId, logoUrl: { contains: path } }, select: { id: true } }),
    prisma.galleryImage.findFirst({ where: { chapterId, url: { contains: path } }, select: { id: true } }),
  ]);
  if (!logo && !photo) return imageNotFound();

  return showImage(path, "public, max-age=3600");
}
