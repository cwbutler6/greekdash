import { IMAGE_TYPES, IMAGE_TYPES_ERROR, LOGO_TYPES, MAX_PHOTO_SIZE } from "@/lib/chapter-images";
import { PROFILE_IMAGE_TYPES } from "@/lib/validations/profile";

export type UploadKind = "file" | "gallery" | "logo" | "profile";

const MB = 1024 * 1024;

export const UPLOAD_RULES: Record<UploadKind, { maxSize: number; types?: string[]; adminOnly?: boolean }> = {
  file: { maxSize: 10 * MB },
  gallery: { maxSize: MAX_PHOTO_SIZE, types: IMAGE_TYPES, adminOnly: true },
  logo: { maxSize: 5 * MB, types: LOGO_TYPES, adminOnly: true },
  profile: { maxSize: 5 * MB, types: PROFILE_IMAGE_TYPES },
};

export const isUploadKind = (value: unknown): value is UploadKind =>
  typeof value === "string" && Object.hasOwn(UPLOAD_RULES, value);

/** Why this file can't be uploaded, in words for the person, or null when it can. */
export function uploadProblem(kind: UploadKind, size: number, contentType: string): string | null {
  const { maxSize, types } = UPLOAD_RULES[kind];
  if (!Number.isSafeInteger(size) || size <= 0) return "This file is empty";
  if (size > maxSize) return `${types ? "Pictures" : "Files"} can be up to ${maxSize / MB}MB`;
  if (types && !types.includes(contentType)) return IMAGE_TYPES_ERROR;
  return null;
}
