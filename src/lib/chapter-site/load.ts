import { cache } from "react";
import { prisma } from "@/lib/db";
import { chapterImageSrc } from "@/lib/chapter-images";
import { firstDraft, readContent, type SiteContent } from "./content";

export interface SitePhoto {
  id: string;
  src: string;
  caption: string | null;
}

export interface SiteEvent {
  id: string;
  title: string;
  description: string;
  startDate: Date;
  location: string;
}

export interface ChapterSite {
  chapter: {
    name: string;
    slug: string;
    schoolName: string | null;
    logoSrc: string | null;
    primaryColor: string | null;
    secondaryColor: string | null;
  };
  content: SiteContent;
  /** Only the photos this content uses, and only those still in the chapter's gallery */
  photos: Map<string, SitePhoto>;
  events: SiteEvent[];
  preview: boolean;
}

/** Events the chapter marked public. The website lists these and no others. */
export const publicEventsWhere = () => ({
  isPublic: true,
  status: { not: "CANCELED" as const },
  startDate: { gte: new Date() },
});

async function load(slug: string, preview: boolean): Promise<ChapterSite | null> {
  const chapter = await prisma.chapter.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      schoolName: true,
      logoUrl: true,
      primaryColor: true,
      secondaryColor: true,
      publicInfo: true,
      website: { select: preview ? { draft: true } : { published: true } },
    },
  });
  if (!chapter) return null;

  const saved = chapter.website as { draft?: unknown; published?: unknown } | null;
  const content = preview
    ? readContent(saved?.draft) ?? firstDraft(chapter)
    : readContent(saved?.published);
  if (!content) return null;

  const photoIds = [
    content.coverPhotoId,
    ...content.photoIds,
    ...content.officers.map((officer) => officer.photoId),
  ].filter((id): id is string => !!id);

  const [photos, events] = await Promise.all([
    photoIds.length
      ? prisma.galleryImage.findMany({
          // Photos uploaded before 2027 were saved without their address, so they can't be shown
          where: { chapterId: chapter.id, id: { in: photoIds }, url: { not: "/gallery/" } },
          select: { id: true, url: true, caption: true },
        })
      : [],
    content.show.events
      ? prisma.event.findMany({
          where: { chapterId: chapter.id, ...publicEventsWhere() },
          orderBy: { startDate: "asc" },
          take: 50,
          select: { id: true, title: true, description: true, startDate: true, location: true },
        })
      : [],
  ]);

  return {
    chapter: {
      name: chapter.name,
      slug: chapter.slug,
      schoolName: chapter.schoolName,
      logoSrc: chapter.logoUrl ? chapterImageSrc(chapter.logoUrl) : null,
      primaryColor: chapter.primaryColor,
      secondaryColor: chapter.secondaryColor,
    },
    content,
    photos: new Map(photos.map(({ id, url, caption }) => [id, { id, caption, src: chapterImageSrc(url) }])),
    events,
    preview,
  };
}

/** The website as visitors see it, or null when the chapter hasn't published one */
export const loadPublishedSite = cache((slug: string) => load(slug, false));

/** The draft. Check that the person is an active officer of this chapter before calling this. */
export const loadDraftSite = cache((slug: string) => load(slug, true));
