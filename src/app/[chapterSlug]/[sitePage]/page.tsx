import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findSitePage, renderSitePage } from "@/components/chapter-site/site-pages";
import { loadPublishedSite } from "@/lib/chapter-site/load";
import { siteMetadata } from "@/lib/chapter-site/metadata";
import { isSitePageKey } from "@/lib/chapter-site/paths";

type Props = { params: Promise<{ chapterSlug: string; sitePage: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { chapterSlug, sitePage } = await params;
  const site = isSitePageKey(sitePage) ? await loadPublishedSite(chapterSlug) : null;
  const page = site && findSitePage(site, [sitePage]);
  return page ? siteMetadata(site, { title: page.title, path: sitePage }) : {};
}

/** About, officers, events, photos and contact on a chapter's published website */
export default async function ChapterSitePage({ params }: Props) {
  const { chapterSlug, sitePage } = await params;
  // Any other address with two parts ends up here too, so don't look those up
  const site = isSitePageKey(sitePage) ? await loadPublishedSite(chapterSlug) : null;
  return (site && renderSitePage(site, [sitePage])) ?? notFound();
}
