import type { ChapterFile } from "@greekdash/shared/api";

export const deleteOpenedFiles = () => {};
export const isFirstRun = () => false;
export async function openFile(url: string, _file: ChapterFile) {
  window.open(url, "_blank", "noopener");
}
