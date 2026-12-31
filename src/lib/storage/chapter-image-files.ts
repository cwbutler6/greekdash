import { prisma } from '@/lib/db';
import { deleteObject } from './index';

/** Deletes the stored file behind a logo or gallery photo, so it stops using up storage. */
export async function deleteChapterImageFile(chapterId: string, savedUrl: string | null) {
  // Exactly <this chapter>/<file name>, so a made-up address can't reach another chapter's files
  const [folder, file] = savedUrl?.split('?')[0].split('/').slice(-2) ?? [];
  if (folder !== chapterId || !/^[\w-]+(\.\w+)?$/.test(file)) return;
  const path = `${folder}/${file}`;

  try {
    await deleteObject(path);
  } catch (error) {
    // Keep the record: the file is still there and still counts toward storage.
    console.error('Error deleting an image from storage:', error);
    return;
  }
  await prisma.file.deleteMany({ where: { chapterId, path } });
}
