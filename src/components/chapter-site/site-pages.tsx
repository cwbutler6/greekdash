import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import ContactForm from "@/app/[chapterSlug]/contact-form";
import type { ChapterSite, SitePhoto } from "@/lib/chapter-site/load";
import { galleryPhotos, hasSitePage, siteBase, sitePageTitle } from "@/lib/chapter-site/nav";
import { isSitePageKey, type SitePageKey } from "@/lib/chapter-site/paths";
import { cleanPublicHtml } from "@/lib/public-html";
import { EventItem } from "./event-item";
import { SiteShell } from "./site-shell";

const wrap = "mx-auto max-w-6xl px-4 md:px-6";
const moreLink = "font-semibold text-(--site-ink) underline underline-offset-4";

function RichText({ html }: { html: string }) {
  return (
    <div
      className="max-w-prose space-y-4 text-lg leading-relaxed break-words [&_a]:text-(--site-ink) [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
      dangerouslySetInnerHTML={{ __html: cleanPublicHtml(html) }}
    />
  );
}

function Photos({ photos, captions = false }: { photos: SitePhoto[]; captions?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      {photos.map((photo) => (
        <li key={photo.id}>
          <a href={photo.src} className="relative block aspect-[4/3] overflow-hidden">
            <Image
              src={photo.src}
              alt={photo.caption || "Chapter photo"}
              fill
              sizes="(max-width: 768px) 50vw, 380px"
              className="object-cover"
            />
          </a>
          {captions && photo.caption && <p className="mt-2 text-sm break-words">{photo.caption}</p>}
        </li>
      ))}
    </ul>
  );
}

function HomePage({ site }: { site: ChapterSite }) {
  const { chapter, content, photos, events } = site;
  const base = siteBase(site);
  const cover = content.coverPhotoId ? photos.get(content.coverPhotoId) : undefined;
  const somePhotos = hasSitePage(site, "photos") ? galleryPhotos(site).slice(0, 6) : [];
  const nextEvents = hasSitePage(site, "events") ? events.slice(0, 3) : [];

  return (
    <>
      <section className="border-b-[12px] border-(--site-secondary) bg-(--site-primary) text-(--site-on-primary)">
        <div className={cover ? "grid md:grid-cols-2" : wrap}>
          <div
            className={
              cover
                ? "flex flex-col justify-end px-4 py-14 md:min-h-[34rem] md:py-16 md:pr-10 md:pl-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))]"
                : "flex flex-col justify-end py-16 md:min-h-[26rem]"
            }
          >
            <h1 className="text-[clamp(2.25rem,5.5vw,4.5rem)] leading-[1.02] font-extrabold break-words [font-stretch:118%]">
              {chapter.name}
            </h1>
            {chapter.schoolName && <p className="mt-4 text-lg">{chapter.schoolName}</p>}
            {content.headline && <p className="mt-6 max-w-xl text-xl font-medium md:text-2xl">{content.headline}</p>}
          </div>
          {cover && (
            <div className="relative aspect-[4/3] md:aspect-auto">
              <Image src={cover.src} alt={cover.caption || ""} fill priority sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />
            </div>
          )}
        </div>
      </section>

      <div className={`${wrap} space-y-16 py-14 md:space-y-20 md:py-20`}>
        {content.intro && (
          <section className="space-y-5">
            <p className="max-w-3xl text-xl leading-relaxed whitespace-pre-line break-words md:text-2xl md:leading-relaxed">
              {content.intro}
            </p>
            {hasSitePage(site, "about") && (
              <Link href={`${base}/about`} className={moreLink}>
                More about us
              </Link>
            )}
          </section>
        )}
        {!content.intro && hasSitePage(site, "about") && (
          <section className="space-y-5">
            <h2 className="text-3xl font-bold">About us</h2>
            <RichText html={content.about} />
          </section>
        )}
        {nextEvents.length > 0 && (
          <section>
            <h2 className="mb-6 text-3xl font-bold">Coming up</h2>
            <ul className="border-b">
              {nextEvents.map((event) => (
                <EventItem key={event.id} event={event} chapterSlug={chapter.slug} />
              ))}
            </ul>
            {events.length > nextEvents.length && (
              <p className="mt-6">
                <Link href={`${base}/events`} className={moreLink}>
                  See all events
                </Link>
              </p>
            )}
          </section>
        )}
        {somePhotos.length > 0 && (
          <section>
            <h2 className="mb-6 text-3xl font-bold">Photos</h2>
            <Photos photos={somePhotos} />
            {galleryPhotos(site).length > somePhotos.length && (
              <p className="mt-6">
                <Link href={`${base}/photos`} className={moreLink}>
                  See all photos
                </Link>
              </p>
            )}
          </section>
        )}
        {hasSitePage(site, "contact") && (
          <section className="space-y-3">
            <h2 className="text-3xl font-bold">Get in touch</h2>
            <Link
              href={`${base}/contact`}
              className="inline-block bg-(--site-primary) px-6 py-3 font-semibold text-(--site-on-primary) underline-offset-4 hover:underline"
            >
              Contact us
            </Link>
          </section>
        )}
      </div>
    </>
  );
}

function OfficersPage({ site }: { site: ChapterSite }) {
  const { officers } = site.content;
  const photoOf = (id: string | null) => (id ? site.photos.get(id) : undefined);

  // Without any pictures a plain list reads better than a wall of empty frames
  if (!officers.some((officer) => photoOf(officer.photoId))) {
    return (
      <ul className="grid gap-x-12 md:grid-cols-2">
        {officers.map((officer, index) => (
          <li key={index} className="border-t py-4">
            <p className="text-xl font-bold break-words">{officer.name}</p>
            {officer.role && <p className="text-muted-foreground break-words">{officer.role}</p>}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6">
      {officers.map((officer, index) => {
        const photo = photoOf(officer.photoId);
        return (
          <li key={index} className="min-w-0">
            <div className="relative mb-3 flex aspect-[4/5] items-end overflow-hidden bg-(--site-primary) p-4 text-(--site-on-primary)">
              {photo ? (
                <Image src={photo.src} alt="" fill sizes="(max-width: 768px) 50vw, 270px" className="object-cover" />
              ) : (
                <span aria-hidden="true" className="text-5xl font-extrabold [font-stretch:118%]">
                  {officer.name.charAt(0)}
                </span>
              )}
            </div>
            <p className="font-bold break-words">{officer.name}</p>
            {officer.role && <p className="text-muted-foreground break-words">{officer.role}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function ContactPage({ site }: { site: ChapterSite }) {
  const { intro, location, links, form } = site.content.contact;
  return (
    <div className="grid gap-12 md:grid-cols-2">
      <div className="space-y-6 text-lg">
        {intro && <p className="max-w-prose whitespace-pre-line break-words">{intro}</p>}
        {form && !intro && <p>Use the form to send the chapter a message.</p>}
        {location && <p className="whitespace-pre-line break-words">{location}</p>}
        {links.length > 0 && (
          <ul className="space-y-2">
            {links.map((link, index) => (
              <li key={index}>
                <a href={link.url} rel="noopener noreferrer nofollow" className={moreLink}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {form && (
        <ContactForm
          chapterSlug={site.chapter.slug}
          primaryColor={site.chapter.primaryColor || "#0b3038"}
          preview={site.preview}
        />
      )}
    </div>
  );
}

function pageBody(site: ChapterSite, page: SitePageKey): ReactNode {
  switch (page) {
    case "about":
      return <RichText html={site.content.about} />;
    case "officers":
      return <OfficersPage site={site} />;
    case "events":
      return site.events.length > 0 ? (
        <ul className="border-b">
          {site.events.map((event) => (
            <EventItem key={event.id} event={event} chapterSlug={site.chapter.slug} />
          ))}
        </ul>
      ) : (
        <p className="text-lg">No public events are planned right now. Check back soon.</p>
      );
    case "photos":
      return <Photos photos={galleryPhotos(site)} captions />;
    case "contact":
      return <ContactPage site={site} />;
  }
}

/** The title and body of one page, or null when this website has no such page */
export function findSitePage(site: ChapterSite, path: string[]): { title: string; body: ReactNode } | null {
  if (path.length === 1 && isSitePageKey(path[0]) && hasSitePage(site, path[0])) {
    return { title: sitePageTitle(path[0]), body: pageBody(site, path[0]) };
  }
  if (path.length === 2 && path[0] === "pages") {
    const page = site.content.pages.find(({ slug }) => slug === path[1]);
    if (page) return { title: page.title, body: <RichText html={page.body} /> };
  }
  return null;
}

/** Renders any page of the site. `path` is what comes after the chapter's address, empty for the home page. */
export function renderSitePage(site: ChapterSite, path: string[]): ReactNode {
  if (path.length === 0) {
    return (
      <SiteShell site={site}>
        <HomePage site={site} />
      </SiteShell>
    );
  }
  const page = findSitePage(site, path);
  if (!page) return null;
  return (
    <SiteShell site={site}>
      <div className="border-b-8 border-(--site-secondary) bg-(--site-primary) text-(--site-on-primary)">
        <h1 className={`${wrap} py-10 text-4xl font-extrabold break-words [font-stretch:118%] md:py-14 md:text-5xl`}>
          {page.title}
        </h1>
      </div>
      <div className={`${wrap} py-12 md:py-16`}>{page.body}</div>
    </SiteShell>
  );
}
