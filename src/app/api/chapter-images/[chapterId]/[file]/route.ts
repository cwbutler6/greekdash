import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/server";

const notFound = () => NextResponse.json({ error: "Image not found" }, { status: 404 });

/** Shows a chapter's logo or a gallery photo to anyone. Every other stored file is refused. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chapterId: string; file: string }> }
) {
  const { chapterId, file } = await params;
  if (!/^[\w-]+$/.test(chapterId) || !/^[\w-]+(\.\w+)?$/.test(file)) return notFound();
  const path = `${chapterId}/${file}`;

  const [logo, photo] = await Promise.all([
    prisma.chapter.findFirst({ where: { id: chapterId, logoUrl: { contains: path } }, select: { id: true } }),
    prisma.galleryImage.findFirst({ where: { chapterId, url: { contains: path } }, select: { id: true } }),
  ]);
  if (!logo && !photo) return notFound();

  const { data, error } = await supabaseAdmin.storage.from("chapter-files").download(path);
  if (error || !data) {
    console.error("Could not load a chapter image:", error);
    return notFound();
  }
  if (!data.type.startsWith("image/")) return notFound();

  return new NextResponse(data, {
    headers: {
      "Content-Type": data.type,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // An SVG can hold scripts, and this address is on our own site
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
