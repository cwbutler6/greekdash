import { z } from "zod";
import { cleanPublicHtml } from "@/lib/public-html";
import { hasText } from "./text";

const text = (label: string, max: number) =>
  z.string().trim().max(max, `${label} can be up to ${max} letters`);
const required = (label: string, max: number) => text(label, max).min(1, `${label} is missing`);

// Counts the formatting too, so this is well above the editor's own 5,000 letters.
// Cleaned here, so nothing that could run is ever stored.
const richText = z
  .string()
  .max(20000, "This text is too long. Please shorten it.")
  .transform((html) => (hasText(html) ? cleanPublicHtml(html) : ""));

const photoId = z.string().max(50);

const link = z.object({
  label: required("The name of the link", 40),
  url: z
    .string()
    .trim()
    .min(1, "A link is missing its address")
    .max(300)
    // People type instagram.com/us, which a browser would look for on our own site
    .transform((url) => (/^[a-z][a-z\d+.-]*:/i.test(url) ? url : `https://${url}`))
    .refine((url) => {
      try {
        const { protocol, hostname } = new URL(url);
        return ["http:", "https:"].includes(protocol) && hostname.includes(".");
      } catch {
        return false;
      }
    }, "That link doesn't look like a web address"),
});

export const siteContentSchema = z.object({
  headline: text("The headline", 120).default(""),
  intro: text("The introduction", 600).default(""),
  coverPhotoId: photoId.nullable().default(null),
  about: richText.default(""),
  // Typed in by an officer on purpose. Nothing here is read from the member list.
  officers: z
    .array(
      z.object({
        name: required("An officer's name", 80),
        role: text("An officer's position", 80).default(""),
        photoId: photoId.nullable().default(null),
      })
    )
    .max(40, "You can list up to 40 officers")
    .default([]),
  photoIds: z.array(photoId).max(60, "You can show up to 60 photos").default([]),
  contact: z
    .object({
      intro: text("The contact text", 600).default(""),
      location: text("The address", 200).default(""),
      form: z.boolean().default(true),
      links: z.array(link).max(8, "You can add up to 8 links").default([]),
    })
    .default({}),
  pages: z
    .array(
      z.object({
        title: required("A page title", 60),
        slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "A page title needs at least one letter or number").max(60),
        body: richText.default(""),
      })
    )
    .max(10, "You can add up to 10 extra pages")
    .refine(
      (pages) => new Set(pages.map((page) => page.slug)).size === pages.length,
      "Two pages have the same title. Please rename one."
    )
    .default([]),
  show: z
    .object({
      about: z.boolean().default(true),
      officers: z.boolean().default(true),
      events: z.boolean().default(true),
      photos: z.boolean().default(true),
      contact: z.boolean().default(true),
    })
    .default({}),
});

export type SiteContent = z.infer<typeof siteContentSchema>;

/** What an officer sees the first time: the text the chapter already wrote, and nobody's name. */
export function firstDraft(chapter: { publicInfo: string | null }): SiteContent {
  return siteContentSchema.parse({ about: chapter.publicInfo?.slice(0, 20000) ?? "" });
}

/** Reads saved content. Anything we can't understand counts as no website rather than an error. */
export function readContent(saved: unknown): SiteContent | null {
  const parsed = siteContentSchema.safeParse(saved);
  return parsed.success ? parsed.data : null;
}

/** Postgres hands JSON back with its keys in another order, so compare the parsed forms. */
export function sameContent(a: SiteContent | null, b: SiteContent | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
