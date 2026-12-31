import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, getObject } = vi.hoisted(() => ({
  db: { chapter: { findFirst: vi.fn() }, galleryImage: { findFirst: vi.fn() } },
  getObject: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/storage/index", () => ({ getObject }));

import { GET } from "@/app/api/chapter-images/[chapterId]/[file]/route";
import { chapterImageSrc } from "@/lib/chapter-images";
import { cleanPublicHtml } from "@/lib/public-html";

describe("chapter images", () => {
  const get = (file: string) =>
    GET(new Request("http://localhost/"), { params: Promise.resolve({ chapterId: "c1", file }) });

  beforeEach(() => {
    vi.clearAllMocks();
    db.chapter.findFirst.mockResolvedValue(null);
    db.galleryImage.findFirst.mockResolvedValue(null);
    getObject.mockResolvedValue(new Response("x", { headers: { "content-type": "image/png" } }));
  });

  it("refuses files that are not a logo or gallery photo", async () => {
    expect((await get("minutes.pdf")).status).toBe(404);
    expect(getObject).not.toHaveBeenCalled();
  });

  it("refuses odd names before looking anything up", async () => {
    expect((await get("../c2/x.png")).status).toBe(404);
    expect((await get("%")).status).toBe(404);
    expect(db.chapter.findFirst).not.toHaveBeenCalled();
  });

  it("shows a logo without letting it run scripts", async () => {
    db.chapter.findFirst.mockResolvedValue({ id: "c1" });
    const response = await get("a-1.png");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(response.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(await response.text()).toBe("x");
    expect(getObject).toHaveBeenCalledWith("c1/a-1.png");
  });

  it("answers not found when the file is missing or storage is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.chapter.findFirst.mockResolvedValue({ id: "c1" });
    getObject.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("down"));
    expect((await get("a-1.png")).status).toBe(404);
    expect((await get("a-1.png")).status).toBe(404);
  });

  it("refuses a logo that is not an image", async () => {
    db.chapter.findFirst.mockResolvedValue({ id: "c1" });
    getObject.mockResolvedValue(new Response("x", { headers: { "content-type": "text/html" } }));
    expect((await get("a-1.html")).status).toBe(404);
  });

  it("reads addresses saved before storage was private", () => {
    expect(chapterImageSrc("https://x.supabase.co/storage/v1/object/public/chapter-files/c1/a.png?t=1")).toBe(
      "/api/chapter-images/c1/a.png?t=1"
    );
    expect(chapterImageSrc("/api/chapter-images/c1/a.png")).toBe("/api/chapter-images/c1/a.png");
  });
});

describe("text on public pages", () => {
  it("drops anything that could run", () => {
    const dirty =
      '<p onclick="x()">Hi</p><script>x()</script><img src=x onerror=x()><a href="javascript:x()">a</a><svg onload=x()></svg><iframe src="//e"></iframe><p style="position:fixed">b</p>';
    const clean = cleanPublicHtml(dirty);
    expect(clean).not.toMatch(/script|onclick|onerror|onload|img|svg|iframe|style/i);
    expect(clean).toContain("<p>Hi</p>");
  });

  it("keeps the editor's formatting", () => {
    const html = "<h2>Us</h2><p><strong>Bold</strong> <em>it</em></p><ul><li><p>One</p></li></ul>";
    expect(cleanPublicHtml(html)).toBe(html);
    expect(cleanPublicHtml('<a href="https://example.com">x</a>')).toContain('href="https://example.com"');
  });
});
