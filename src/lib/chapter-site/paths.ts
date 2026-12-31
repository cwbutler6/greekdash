import { isReservedSlug } from "@/lib/reserved-slugs";

/** The pages every chapter website can have, next to its home page */
export const SITE_PAGES = ["about", "officers", "events", "photos", "contact"] as const;
export type SitePageKey = (typeof SITE_PAGES)[number];

export const isSitePageKey = (page: string): page is SitePageKey =>
  (SITE_PAGES as readonly string[]).includes(page);

const SUBPAGE = new RegExp(`^/(?!api/)[a-zA-Z0-9-]+/(?:${SITE_PAGES.join("|")}|pages/[a-z0-9-]+)$`);

/** A website page below the home page, like /my-chapter/about. Anyone may ask for these. */
export const isChapterSiteSubpage = (pathname: string) => SUBPAGE.test(pathname);

/** Any page of a chapter's website, its home page and an officer's preview included */
export function isChapterSitePath(pathname: string): boolean {
  if (isChapterSiteSubpage(pathname)) return true;
  if (/^\/[a-zA-Z0-9-]+\/website-preview(\/|$)/.test(pathname)) return true;
  const slug = pathname.match(/^\/([a-zA-Z0-9-]+)$/)?.[1];
  return !!slug && !isReservedSlug(slug);
}
