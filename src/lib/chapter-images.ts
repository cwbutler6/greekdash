/**
 * Logos and gallery photos are on the chapter's public page, but they are kept
 * in the same private storage as member files. This address shows only those.
 */
const ROUTE = "/api/chapter-images/";
const OLD_PUBLIC_ADDRESS = "/storage/v1/object/public/chapter-files/";

export function chapterImageUrl(storagePath: string): string {
  return `${ROUTE}${storagePath}`;
}

/** Where to load a saved image from. Images saved before 2027 point straight at storage. */
export function chapterImageSrc(savedUrl: string): string {
  const at = savedUrl.indexOf(OLD_PUBLIC_ADDRESS);
  return at === -1 ? savedUrl : chapterImageUrl(savedUrl.slice(at + OLD_PUBLIC_ADDRESS.length));
}

/** Pictures every browser can show. Photos straight from an iPhone (HEIC) are not among them. */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"];
export const LOGO_TYPES = [...IMAGE_TYPES, "image/svg+xml"];
export const IMAGE_TYPES_ERROR = "Please choose a JPG, PNG, GIF or WebP picture";
export const MAX_PHOTO_SIZE = 10 * 1024 * 1024; // 10MB
