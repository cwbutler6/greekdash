import { Directory, File, Paths } from "expo-file-system";
import type { ChapterFile } from "@greekdash/shared/api";

const folder = new Directory(Paths.cache, "chapter-files");

/** Opened files are copies in the phone's temporary space. Clear them on sign-out and when the app starts. */
export function deleteOpenedFiles() {
  if (folder.exists) folder.delete();
}

/** Downloads a file and shows it with the phone's own viewer. */
export async function openFile(url: string, { id, name, mimeType }: ChapterFile) {
  const place = new Directory(folder, id);
  if (!place.exists) place.create({ intermediates: true });
  const file = await File.downloadFileAsync(url, new File(place, name.replace(/[/\\:]/g, "-")), {
    idempotent: true,
  });
  if (!(await file.canPreview({ mimeType }))) {
    throw new Error("This phone has no app that can open this file.");
  }
  await file.preview({ title: name, mimeType });
}

const installMarker = new File(Paths.document, "installed");

/**
 * True the first time the app runs. An iPhone keeps a deleted app's sign-in, so
 * whoever installs it again must not find the last person still signed in.
 */
export function isFirstRun() {
  if (installMarker.exists) return false;
  installMarker.create();
  return true;
}
