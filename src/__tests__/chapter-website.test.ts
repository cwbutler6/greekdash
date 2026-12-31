import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";

const { db, user } = vi.hoisted(() => ({
  user: vi.fn(),
  db: {
    chapter: { findUnique: vi.fn() },
    membership: { findFirst: vi.fn() },
    galleryImage: { findMany: vi.fn() },
    event: { findMany: vi.fn() },
    chapterWebsite: { create: vi.fn(), updateMany: vi.fn() },
    auditLog: { create: vi.fn() },
    contactMessage: { findFirst: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: user }));
vi.mock("@/lib/notify-admins", () => ({ notifyChapterAdmins: vi.fn() }));

import { DELETE, PUT } from "@/app/api/chapters/[chapterSlug]/website/route";
import { POST as sendMessage } from "@/app/api/contact/route";
import { renderSitePage } from "@/components/chapter-site/site-pages";
import { firstDraft, readContent, sameContent, siteContentSchema } from "@/lib/chapter-site/content";
import { loadDraftSite, loadPublishedSite } from "@/lib/chapter-site/load";
import { siteMetadata } from "@/lib/chapter-site/metadata";
import { siteNav } from "@/lib/chapter-site/nav";
import { isChapterSitePath, isChapterSiteSubpage } from "@/lib/chapter-site/paths";
import { pageSlug } from "@/lib/chapter-site/text";

const context = { params: Promise.resolve({ chapterSlug: "abc" }) };
const request = (body: unknown, url = "http://localhost/x") =>
  new NextRequest(url, { method: "POST", body: JSON.stringify(body) });
const content = (values = {}) => siteContentSchema.parse(values);

beforeEach(() => {
  vi.clearAllMocks();
  user.mockResolvedValue({ id: "u1" });
  db.chapter.findUnique.mockResolvedValue({ id: "c1" });
  db.membership.findFirst.mockResolvedValue({ id: "m1" });
  db.galleryImage.findMany.mockResolvedValue([]);
  db.event.findMany.mockResolvedValue([]);
  db.chapterWebsite.updateMany.mockResolvedValue({ count: 1 });
});

describe("saving a website", () => {
  it("is for the chapter's active admins only", async () => {
    db.membership.findFirst.mockResolvedValue(null);
    expect((await PUT(request({ content: {}, version: 0 }), context)).status).toBe(403);
    expect((await DELETE(request({}), context)).status).toBe(403);
    expect(db.membership.findFirst.mock.calls[0][0].where).toMatchObject({ userId: "u1", chapterId: "c1", isActive: true });
    user.mockResolvedValue(undefined);
    expect((await PUT(request({ content: {}, version: 0 }), context)).status).toBe(401);
    expect(db.chapterWebsite.create).not.toHaveBeenCalled();
    expect(db.chapterWebsite.updateMany).not.toHaveBeenCalled();
  });

  it("leaves the public copy alone unless asked to publish", async () => {
    await PUT(request({ content: { headline: "Hi" }, version: 3 }), context);
    const saved = db.chapterWebsite.updateMany.mock.calls[0][0];
    expect(saved.where).toEqual({ chapterId: "c1", version: 3 });
    expect(saved.data.draft.headline).toBe("Hi");
    expect(saved.data).not.toHaveProperty("published");
    expect(db.auditLog.create).not.toHaveBeenCalled();

    await PUT(request({ content: { headline: "Hi" }, version: 4, publish: true }), context);
    expect(db.chapterWebsite.updateMany.mock.calls[1][0].data.published.headline).toBe("Hi");
    expect(db.auditLog.create.mock.calls[0][0].data.action).toBe("website.published");
  });

  it("won't overwrite another officer's save", async () => {
    db.chapterWebsite.updateMany.mockResolvedValue({ count: 0 });
    expect((await PUT(request({ content: {}, version: 2 }), context)).status).toBe(409);
  });

  it("drops photos that aren't in the chapter's own gallery", async () => {
    db.galleryImage.findMany.mockResolvedValue([{ id: "mine" }]);
    const body = { coverPhotoId: "theirs", photoIds: ["mine", "theirs"], officers: [{ name: "Mia", photoId: "theirs" }] };
    const saved = await (await PUT(request({ content: body, version: 1 }), context)).json();
    expect(saved.content).toMatchObject({ coverPhotoId: null, photoIds: ["mine"], officers: [{ name: "Mia", photoId: null }] });
    expect(db.galleryImage.findMany.mock.calls[0][0].where.chapterId).toBe("c1");
  });
});

describe("website content", () => {
  it("cleans text and refuses links that could run", () => {
    expect(content({ about: '<p>Hi</p><script>x()</script>' }).about).toBe("<p>Hi</p>");
    expect(content({ about: "<p></p>" }).about).toBe("");
    const withLink = (url: string) => siteContentSchema.safeParse({ contact: { links: [{ label: "x", url }] } });
    expect(withLink("javascript:alert(1)").success).toBe(false);
    expect(withLink("data:text/html,x").success).toBe(false);
    expect(withLink("instagram.com/abc").data?.contact.links[0].url).toBe("https://instagram.com/abc");
  });

  it("starts with the chapter's own text and nobody's name", () => {
    expect(firstDraft({ publicInfo: "<p>Us</p>" })).toMatchObject({ about: "<p>Us</p>", officers: [], photoIds: [] });
  });

  it("refuses two pages at one address", () => {
    const page = { title: "Our Work", slug: pageSlug("Our Work!"), body: "" };
    expect(page.slug).toBe("our-work");
    expect(siteContentSchema.safeParse({ pages: [page, page] }).success).toBe(false);
  });

  it("compares content whatever order the keys come back in", () => {
    const a = content({ headline: "A", about: "<p>b</p>" });
    const shuffled = Object.fromEntries(Object.entries(a).reverse());
    expect(sameContent(a, readContent(shuffled))).toBe(true);
  });
});

describe("what visitors see", () => {
  const chapter = { id: "c1", name: "Abc", slug: "abc", schoolName: null, logoUrl: null, primaryColor: null, secondaryColor: null, publicInfo: "<p>Us</p>" };

  it("shows nothing before publishing, while an admin's preview works", async () => {
    db.chapter.findUnique.mockResolvedValue({ ...chapter, website: { published: null } });
    expect(await loadPublishedSite("abc")).toBeNull();
    expect(db.chapter.findUnique.mock.calls[0][0].select.website).toEqual({ select: { published: true } });
    db.chapter.findUnique.mockResolvedValue({ ...chapter, website: null });
    expect((await loadDraftSite("abc"))?.content.about).toBe("<p>Us</p>");
  });

  it("lists only pages that are on and have something to show", async () => {
    const published = content({ officers: [{ name: "Mia" }], show: { officers: false }, pages: [{ title: "Work", slug: "work" }] });
    db.chapter.findUnique.mockResolvedValue({ ...chapter, website: { published } });
    const site = await loadPublishedSite("abc");
    expect(siteNav(site!).map(({ label }) => label)).toEqual(["Events", "Work", "Contact"]);
    expect(db.event.findMany.mock.calls[0][0].where).toMatchObject({ chapterId: "c1", isPublic: true, status: { not: "CANCELED" } });
  });

  it("keeps the text of a hidden About page out of search results", async () => {
    const describe = async (about: boolean) => {
      const published = content({ about: "<p>Our story</p>", show: { about } });
      db.chapter.findUnique.mockResolvedValue({ ...chapter, website: { published } });
      return siteMetadata((await loadPublishedSite("abc"))!, null).description;
    };
    expect(await describe(true)).toBe("Our story");
    expect(await describe(false)).not.toContain("Our story");
  });

  it("links each public event to its own page", async () => {
    db.chapter.findUnique.mockResolvedValue({ id: "c1", name: "Test", slug: "abc", website: { published: content({ show: { events: true } }) } });
    db.event.findMany.mockResolvedValue([{ id: "e1", title: "Gala", description: "", location: "Hall", startDate: new Date() }]);
    const site = (await loadPublishedSite("abc"))!;
    for (const path of [[], ["events"]]) {
      expect(renderToStaticMarkup(renderSitePage(site, path))).toContain('href="/abc/events/e1"');
    }
  });

  it("opens website pages to everyone and nothing else", () => {
    for (const path of ["/abc/about", "/abc/contact", "/abc/pages/our-work"]) expect(isChapterSiteSubpage(path)).toBe(true);
    for (const path of ["/abc/admin", "/abc/portal", "/abc/profile", "/abc/website-preview", "/abc/about/x", "/api/chapters/events", "/api/events"]) {
      expect(isChapterSiteSubpage(path)).toBe(false);
    }
    expect(isChapterSitePath("/abc")).toBe(true);
    expect(isChapterSitePath("/login")).toBe(false);
  });
});

describe("contact messages", () => {
  const message = { name: "Jo", email: "jo@example.com", message: "Hello there, chapter", chapterSlug: "abc" };

  it("need a published website with its form switched on", async () => {
    db.chapter.findUnique.mockResolvedValue({ id: "c1", name: "Abc", website: null });
    expect((await sendMessage(request(message))).status).toBe(403);
    db.chapter.findUnique.mockResolvedValue({ id: "c1", name: "Abc", website: { published: content({ contact: { form: false } }) } });
    expect((await sendMessage(request(message))).status).toBe(403);
    expect(db.contactMessage.create).not.toHaveBeenCalled();

    db.chapter.findUnique.mockResolvedValue({ id: "c1", name: "Abc", website: { published: content() } });
    db.contactMessage.create.mockResolvedValue({ id: "x" });
    expect((await sendMessage(request(message))).status).toBe(201);
  });
});
