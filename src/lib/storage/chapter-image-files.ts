import { prisma } from '@/lib/db';
import { deleteObject } from './index';

/** Deletes the stored file behind a logo or gallery photo, so it stops using up storage. */
export async function deleteChapterImageFile(chapterId: string, savedUrl: string | null) {
  if (!savedUrl?.includes(`${chapterId}/`)) return;
  const [path] = savedUrl.slice(savedUrl.lastIndexOf(`${chapterId}/`)).split('?');

  try {
    await deleteObject(path);
  } catch (error) {
    // Keep the record: the file is still there and still counts toward storage.
    console.error('Error deleting an image from storage:', error);
    return;
  }
  await prisma.file.deleteMany({ where: { chapterId, path } });
}
