import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findSitePage, renderSitePage } from "@/components/chapter-site/site-pages";
import { loadPublishedSite } from "@/lib/chapter-site/load";
import { siteMetadata } from "@/lib/chapter-site/metadata";

type Props = { params: Promise<{ chapterSlug: string; pageSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { chapterSlug, pageSlug } = await params;
  const site = await loadPublishedSite(chapterSlug);
  const page = site && findSitePage(site, ["pages", pageSlug]);
  return page ? siteMetadata(site, { title: page.title, path: `pages/${pageSlug}` }) : {};
}

/** A page the chapter added itself */
export default async function ChapterExtraPage({ params }: Props) {
  const { chapterSlug, pageSlug } = await params;
  const site = await loadPublishedSite(chapterSlug);
  return (site && renderSitePage(site, ["pages", pageSlug])) ?? notFound();
}
