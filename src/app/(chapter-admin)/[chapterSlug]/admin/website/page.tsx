import { WebsiteEditor } from "./website-editor";
import { PageHeader } from "@/components/ui/page-header";
import { requireChapterAdmin } from "@/lib/auth";
import { firstDraft, readContent, sameContent } from "@/lib/chapter-site/content";
import { publicEventsWhere } from "@/lib/chapter-site/load";
import { prisma } from "@/lib/db";

export const metadata = { title: "Website" };

export default async function WebsitePage({ params }: { params: Promise<{ chapterSlug: string }> }) {
  const { chapterSlug } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);

  const [website, events] = await Promise.all([
    prisma.chapterWebsite.findUnique({ where: { chapterId: chapter.id } }),
    prisma.event.findMany({
      where: { chapterId: chapter.id, ...publicEventsWhere() },
      orderBy: { startDate: "asc" },
      take: 50,
      select: { id: true, title: true, location: true, startDate: true },
    }),
  ]);
  const published = readContent(website?.published);
  const draft = readContent(website?.draft);

  return (
    <>
      <PageHeader
        title="Website"
        description="Build your chapter's public website. Nobody outside your chapter's admins sees it until you publish."
      />
      <WebsiteEditor
        chapterSlug={chapterSlug}
        chapterName={chapter.name}
        initial={{
          content: draft ?? firstDraft(chapter),
          version: website?.version ?? 0,
          status: !published ? "draft" : sameContent(draft, published) ? "live" : "changed",
        }}
        events={events}
      />
    </>
  );
}
