import { hasText } from "./text";
import type { ChapterSite } from "./load";
import type { SitePageKey } from "./paths";

const LABELS: Record<SitePageKey, string> = {
  about: "About",
  officers: "Officers",
  events: "Events",
  photos: "Photos",
  contact: "Contact",
};

/** The photos picked for the Photos page, in the order they were picked */
export const galleryPhotos = ({ content, photos }: ChapterSite) =>
  content.photoIds.flatMap((id) => photos.get(id) ?? []);

/** A page is part of the site when it is switched on and has something on it */
export function hasSitePage(site: ChapterSite, page: SitePageKey): boolean {
  const { content } = site;
  if (!content.show[page]) return false;
  switch (page) {
    case "about":
      return hasText(content.about);
    case "officers":
      return content.officers.length > 0;
    case "events":
      return true;
    case "photos":
      return galleryPhotos(site).length > 0;
    case "contact": {
      const { form, intro, location, links } = content.contact;
      return form || !!intro || !!location || links.length > 0;
    }
  }
}

/** Where the site's own links start. A preview keeps the officer inside the preview. */
export const siteBase = ({ chapter, preview }: ChapterSite) =>
  preview ? `/${chapter.slug}/website-preview` : `/${chapter.slug}`;

export function siteNav(site: ChapterSite): { href: string; label: string }[] {
  const base = siteBase(site);
  const standard = (["about", "officers", "events", "photos"] as const)
    .filter((page) => hasSitePage(site, page))
    .map((page) => ({ href: `${base}/${page}`, label: LABELS[page] }));
  const extra = site.content.pages.map(({ slug, title }) => ({ href: `${base}/pages/${slug}`, label: title }));
  const contact = hasSitePage(site, "contact") ? [{ href: `${base}/contact`, label: LABELS.contact }] : [];
  return [...standard, ...extra, ...contact];
}

export const sitePageTitle = (page: SitePageKey) => LABELS[page];
