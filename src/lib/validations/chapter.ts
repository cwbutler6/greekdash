import { z } from "zod";

export const chapterNameSchema = z
  .string()
  .trim()
  .min(3, "Chapter name must be at least 3 characters")
  .max(100, "Chapter name must be less than 100 characters");

/** A chapter URL suggested from the chapter's name, like "alpha-beta-gamma". */
export function suggestChapterSlug(chapterName: string): string {
  return chapterName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 30)
    .replace(/^-+|-+$/g, "");
}
