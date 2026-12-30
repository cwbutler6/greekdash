import { supabaseAdmin } from './index';
import { prisma } from '@/lib/db';

export const STORAGE_FULL_ERROR =
  'Your chapter has used all its storage. Delete files you no longer need, then try again.';

export function isStorageFull(error: unknown): boolean {
  return error instanceof Error && error.message.includes('Storage limit exceeded');
}

/** Deletes the stored file behind a logo or gallery photo, so it stops using up storage. */
export async function deleteChapterImageFile(chapterId: string, savedUrl: string | null) {
  const path = savedUrl?.slice(savedUrl.lastIndexOf(`${chapterId}/`));
  if (!savedUrl?.includes(`${chapterId}/`) || !path) return;

  const { error } = await supabaseAdmin.storage.from('chapter-files').remove([path]);
  if (error) {
    // Keep the record: the file is still there and still counts toward storage.
    console.error('Error deleting an image from storage:', error);
    return;
  }
  await prisma.file.deleteMany({ where: { chapterId, path } });
}
