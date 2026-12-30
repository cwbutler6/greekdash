import { randomUUID } from "crypto";
import path from "path";
import { PlanType } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { getStorageLimit } from "@/lib/storage-limits";
import { copyObject, deleteObject, headObject, signedUploadUrl } from "./index";
import { uploadProblem, type UploadKind } from "./upload-rules";

/**
 * Uploads go straight from the browser to storage, because our own server
 * refuses anything over 4.5 MB. It takes three steps:
 *   1. startUpload: we check the person and the file, and hand out a signed address.
 *   2. The browser sends the file there. It lands under pending/, which nothing reads.
 *   3. finishUpload: we check what really arrived, then move it to its own place.
 * The signed address only ever reaches pending/, so it can't change a saved file.
 */
const UPLOAD_SECONDS = 15 * 60;
const UPLOAD_NAME = /^[0-9a-f-]{36}$/;

/** A problem to show the person as it is. */
export class UploadError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

interface Uploader {
  chapterId: string;
  userId: string;
  kind: UploadKind;
}

const pendingKey = ({ chapterId, userId, kind }: Uploader, uploadId: string) =>
  `pending/${chapterId}/${userId}/${kind}/${uploadId}`;

const STORAGE_FULL = "Your chapter has used all its storage. Delete files you no longer need, then try again.";

async function checkRoom(chapterId: string, size: number) {
  const [chapter, used] = await Promise.all([
    prisma.chapter.findUnique({ where: { id: chapterId }, select: { subscription: { select: { plan: true } } } }),
    prisma.file.aggregate({ where: { chapterId }, _sum: { size: true } }),
  ]);
  const limit = getStorageLimit(chapter?.subscription?.plan ?? PlanType.FREE);
  if ((used._sum.size ?? 0) + size > limit) throw new UploadError(STORAGE_FULL, 402);
}

export async function startUpload(uploader: Uploader, file: { size: number; contentType: string }) {
  const contentType = file.contentType || "application/octet-stream";
  const problem = uploadProblem(uploader.kind, file.size, contentType);
  if (problem) throw new UploadError(problem);
  if (uploader.kind !== "profile") await checkRoom(uploader.chapterId, file.size);

  const uploadId = randomUUID();
  return {
    uploadId,
    contentType,
    uploadUrl: await signedUploadUrl(pendingKey(uploader, uploadId), contentType, UPLOAD_SECONDS),
  };
}

export async function finishUpload(uploader: Uploader, uploadId: unknown, fileName: string) {
  if (typeof uploadId !== "string" || !UPLOAD_NAME.test(uploadId)) throw new UploadError("No file provided");
  const { chapterId, kind } = uploader;
  const pending = pendingKey(uploader, uploadId);

  const arrived = await headObject(pending);
  if (!arrived) throw new UploadError("The file did not arrive. Please try again.");

  const extension = path.extname(fileName).toLowerCase();
  const key = `${kind === "profile" ? "profiles/" : ""}${chapterId}/${randomUUID()}${/^\.[a-z0-9]{1,10}$/.test(extension) ? extension : ""}`;
  try {
    const problem = uploadProblem(kind, arrived.size, arrived.contentType);
    if (problem) throw new UploadError(problem);
    if (kind !== "profile") await checkRoom(chapterId, arrived.size);
    await copyObject(pending, key, {
      contentType: arrived.contentType,
      downloadName: kind === "file" ? fileName : undefined,
    });
  } finally {
    await deleteObject(pending).catch((error) => console.error("Could not clear a finished upload:", error));
  }
  return { key, size: arrived.size, contentType: arrived.contentType };
}

/** Finishes an upload and records it as one of the chapter's files. */
export async function saveChapterFile(
  uploader: Uploader & { kind: Exclude<UploadKind, "profile"> },
  upload: { uploadId: unknown; fileName: unknown; folder: string }
) {
  const name = typeof upload.fileName === "string" ? upload.fileName.trim().slice(0, 255) : "";
  if (!name) throw new UploadError("The file needs a name");

  const saved = await finishUpload(uploader, upload.uploadId, name);
  try {
    return await prisma.file.create({
      data: {
        name,
        path: saved.key,
        displayPath: upload.folder,
        mimeType: saved.contentType,
        size: saved.size,
        chapterId: uploader.chapterId,
        uploaderId: uploader.userId,
      },
    });
  } catch (error) {
    await deleteObject(saved.key).catch(() => {});
    throw error;
  }
}
