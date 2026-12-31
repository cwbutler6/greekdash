import { NextResponse } from "next/server";
import { getObject } from "./index";

export const imageNotFound = () => NextResponse.json({ error: "Image not found" }, { status: 404 });

/** Only the plain names we give files ourselves, so nobody can point at another folder. */
export const isImageAddress = (chapterId: string, file: string) =>
  /^[\w-]+$/.test(chapterId) && /^[\w-]+(\.\w+)?$/.test(file);

/** Sends a stored picture. Check that the person may see it before calling this. */
export async function showImage(key: string, cacheControl: string) {
  const stored = await getObject(key).catch((error) => {
    console.error("Could not load an image:", error);
    return null;
  });
  if (!stored) return imageNotFound();

  const contentType = stored.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    await stored.body?.cancel();
    return imageNotFound();
  }

  // Streamed, because our server refuses to send anything over 4.5 MB in one piece
  return new NextResponse(stored.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
      // An SVG can hold scripts, and this address is on our own site
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
