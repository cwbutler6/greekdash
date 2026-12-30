/** Marks a folder that has no files in it yet. Never shown to anyone. */
export const FOLDER_PLACEHOLDER = ".folder_placeholder";

/** "/minutes/2026", without a slash at the end. "/" is the top. */
export function normalizeFolder(path?: string | null): string {
  const parts = (path ?? "")
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part && part !== "." && part !== "..");
  return `/${parts.join("/")}`;
}

/** Folders made before December 2026 were saved with a slash at the end */
export function folderSpellings(folder: string): string[] {
  return folder === "/" ? ["/"] : [folder, `${folder}/`];
}
