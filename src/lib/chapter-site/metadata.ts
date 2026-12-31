import type { Metadata } from "next";
import type { ChapterSite } from "./load";
import { plainText } from "./text";

/** Search and sharing details for one page of a published website */
export function siteMetadata(site: ChapterSite, page: { title: string; path: string } | null): Metadata {
  const { chapter, content, photos } = site;
  const title = page ? `${page.title} | ${chapter.name}` : chapter.name;
  const about = content.intro || content.headline || plainText(content.about);
  const description = about
    ? about.length > 155 ? `${about.slice(0, 155)}...` : about
    : `The website of ${chapter.name}${chapter.schoolName ? ` at ${chapter.schoolName}` : ""}.`;
  const url = `https://greekdash.com/${chapter.slug}${page ? `/${page.path}` : ""}`;
  const cover = content.coverPhotoId ? photos.get(content.coverPhotoId) : undefined;
  // Without a photo of its own, sharing a link must not show GreekDash's picture
  const images = cover?.src.startsWith("/") ? [`https://greekdash.com${cover.src}`] : [];

  return {
    title,
    description,
    openGraph: { title, description, url, siteName: chapter.name, type: "website", locale: "en_US", images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images },
    alternates: { canonical: url },
  };
}
