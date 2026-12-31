import { requireChapterAdmin } from '@/lib/auth';
import { CheckInClient } from './check-in-client';

export default async function CheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterSlug: string; eventId: string }>;
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { chapterSlug, eventId } = await params;
  await requireChapterAdmin(chapterSlug);
  const { code } = await searchParams;
  // Scanning a ticket's QR code with a phone camera opens this page with its code
  return <CheckInClient chapterSlug={chapterSlug} eventId={eventId} scannedCode={typeof code === 'string' ? code : ''} />;
}
