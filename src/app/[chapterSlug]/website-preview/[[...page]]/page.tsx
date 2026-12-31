import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { renderSitePage } from "@/components/chapter-site/site-pages";
import { requireChapterAdmin } from "@/lib/auth";
import { loadDraftSite } from "@/lib/chapter-site/load";

export const metadata: Metadata = { title: "Website preview", robots: { index: false, follow: false } };

/** The draft website, for the chapter's admins only */
export default async function WebsitePreviewPage({
  params,
}: {
  params: Promise<{ chapterSlug: string; page?: string[] }>;
}) {
  const { chapterSlug, page = [] } = await params;
  await requireChapterAdmin(chapterSlug);
  const site = await loadDraftSite(chapterSlug);
  return (site && renderSitePage(site, page)) ?? notFound();
}
