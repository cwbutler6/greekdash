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
