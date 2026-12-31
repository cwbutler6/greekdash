import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AdminLinkButton } from "@/app/[chapterSlug]/admin-link-button";
import type { ChapterSite } from "@/lib/chapter-site/load";
import { siteBase, siteNav } from "@/lib/chapter-site/nav";
import { getChapterColors, getTextColorOnLight } from "@/lib/utils/colors";

const focus = "outline-none focus-visible:ring-2 focus-visible:ring-(--site-ink) focus-visible:ring-offset-2 rounded-sm";

/** The frame around every page of a chapter's website, in the chapter's own colors */
export function SiteShell({ site, children }: { site: ChapterSite; children: ReactNode }) {
  const { chapter, preview } = site;
  const colors = getChapterColors(chapter.primaryColor, chapter.secondaryColor);
  const nav = siteNav(site);
  const base = siteBase(site);

  return (
    <div
      className="flex min-h-screen flex-col bg-white text-foreground"
      style={
        {
          "--site-primary": colors.primary,
          "--site-on-primary": colors.primaryText,
          "--site-secondary": colors.secondary,
          "--site-ink": getTextColorOnLight(colors.primary),
        } as CSSProperties
      }
    >
      {preview && (
        <p className="bg-brand px-4 py-2 text-center text-sm font-semibold text-brand-foreground">
          This is a preview of your saved draft. Only your chapter&apos;s admins can see it.{" "}
          <Link href={`/${chapter.slug}/admin/website`} className="underline underline-offset-4">
            Back to editing
          </Link>
        </p>
      )}
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-3 md:px-6">
          <Link href={base} className={`flex min-w-0 items-center gap-3 font-bold ${focus}`}>
            {chapter.logoSrc && (
              <Image src={chapter.logoSrc} alt="" width={40} height={40} className="size-10 shrink-0 object-contain" />
            )}
            <span className="min-w-0 break-words">{chapter.name}</span>
          </Link>
          {nav.length > 0 && (
            <>
              <nav aria-label="Website" className="hidden flex-wrap gap-x-6 gap-y-1 font-medium md:flex">
                {nav.map(({ href, label }) => (
                  <Link key={href} href={href} className={`underline-offset-4 hover:underline ${focus}`}>
                    {label}
                  </Link>
                ))}
              </nav>
              {/* Plain links, so the menu is closed again on the next page */}
              <details className="w-full md:hidden">
                <summary className={`cursor-pointer py-2 font-medium ${focus}`}>Menu</summary>
                <nav aria-label="Website" className="flex flex-col pb-2">
                  {nav.map(({ href, label }) => (
                    <a key={href} href={href} className={`border-t py-3 ${focus}`}>
                      {label}
                    </a>
                  ))}
                </nav>
              </details>
            </>
          )}
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t-8 border-(--site-secondary) bg-(--site-primary) text-(--site-on-primary)">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-end md:justify-between md:px-6">
          <div className="max-w-prose space-y-2">
            <p className="font-bold break-words">{chapter.name}</p>
            <p className="text-sm">
              This chapter runs its own website.{" "}
              <Link href="/" className="underline underline-offset-4">
                GreekDash
              </Link>{" "}
              hosts it, and is not affiliated with or endorsed by any fraternity, sorority or council.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            {!preview && <AdminLinkButton chapterSlug={chapter.slug} />}
            <Link href={`/${chapter.slug}/portal`} className="underline-offset-4 hover:underline">
              Member sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
