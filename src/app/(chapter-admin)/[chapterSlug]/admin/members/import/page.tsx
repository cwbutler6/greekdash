import Link from 'next/link';
import { requireChapterAdmin } from '@/lib/auth';
import { getNewMemberPlanNames } from '@/lib/new-member-dues';
import ImportClient from './import-client';

export default async function ImportMembersPage({ params }: { params: Promise<{ chapterSlug: string }> }) {
  const { chapterSlug } = await params;
  const { membership } = await requireChapterAdmin(chapterSlug);

  return (
    <div className="container mx-auto py-6">
      <div className="mb-6">
        <Link href={`/${chapterSlug}/admin/members`} className="text-sm text-muted-foreground hover:underline">
          Back to members
        </Link>
        <h1 className="text-3xl font-bold">Import members</h1>
        <p className="text-muted-foreground">
          Bring in your member list from a spreadsheet. Nobody needs an account, and we won&apos;t email anyone.
        </p>
      </div>
      <ImportClient chapterSlug={chapterSlug} newMemberPlans={await getNewMemberPlanNames(membership.chapterId)} />
    </div>
  );
}
