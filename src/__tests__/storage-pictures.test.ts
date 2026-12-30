import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, storage, uploads, getServerSession, requireChapterAdmin } = vi.hoisted(() => ({
  db: {
    chapter: { findUnique: vi.fn(), update: vi.fn() },
    file: { deleteMany: vi.fn() },
    galleryImage: { create: vi.fn() },
    membership: { findFirst: vi.fn() },
    profile: { upsert: vi.fn(), update: vi.fn() },
    user: { findUnique: vi.fn() },
  },
  storage: { getObject: vi.fn(), deleteObject: vi.fn() },
  uploads: { finishUpload: vi.fn(), saveChapterFile: vi.fn() },
  getServerSession: vi.fn(),
  requireChapterAdmin: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/auth", () => ({ authOptions: {}, requireChapterAdmin }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("next-auth/next", () => ({ getServerSession }));
vi.mock("@/lib/storage/index", () => storage);
vi.mock("@/lib/storage/uploads", () => ({
  ...uploads,
  UploadError: class extends Error {
    constructor(message: string, readonly status = 400) {
      super(message);
    }
  },
}));

import { GET } from "@/app/api/profile-images/[chapterId]/[file]/route";
import { POST as savePhoto, DELETE as removePhoto } from "@/app/api/chapters/[chapterSlug]/profile/image/route";
import { POST as saveLogo } from "@/app/api/chapters/[chapterSlug]/logo/route";
import { POST as saveGalleryPhoto } from "@/app/api/chapters/[chapterSlug]/gallery/upload/route";
import { profileImageKey, profileImageSrc, profileImageUrl } from "@/lib/profile-images";
import { UploadError } from "@/lib/storage/uploads";

const OLD = "https://x.supabase.co/storage/v1/object/public/profile-images/profiles/c1/old.jpg?t=123";
const GOOGLE = "https://lh3.googleusercontent.com/a/photo=s96-c";

const slug = { params: Promise.resolve({ chapterSlug: "alpha" }) };
const post = (body: unknown) =>
  new NextRequest("http://localhost/", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getServerSession.mockResolvedValue({ user: { id: "u1", email: "a@example.com" } });
  storage.deleteObject.mockResolvedValue(undefined);
});

describe("showing a profile photo", () => {
  type Row = { userId: string; chapterId: string; isActive: boolean; role: string };
  const member: Row = { userId: "u1", chapterId: "c1", isActive: true, role: "MEMBER" };
  let rows: Row[];

  const get = (file = "a-1.jpg", chapterId = "c1") =>
    GET(new Request("http://localhost/"), { params: Promise.resolve({ chapterId, file }) });

  beforeEach(() => {
    rows = [member];
    // Answers the way the database would, so a missing filter fails these tests
    db.membership.findFirst.mockImplementation(async ({ where }) =>
      rows.find(
        (row) =>
          (where.userId === undefined || row.userId === where.userId) &&
          (where.chapterId === undefined || row.chapterId === where.chapterId) &&
          (where.isActive === undefined || row.isActive === where.isActive) &&
          (where.role === undefined || where.role.in.includes(row.role))
      ) ?? null
    );
    storage.getObject.mockResolvedValue(new Response("x", { headers: { "content-type": "image/jpeg" } }));
  });

  it("shows it to an active member of the chapter", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("x");
    expect(storage.getObject).toHaveBeenCalledWith("profiles/c1/a-1.jpg");
    expect(response.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
  });

  it("refuses someone signed out", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(storage.getObject).not.toHaveBeenCalled();
  });

  it.each([
    ["a member of another chapter", { ...member, chapterId: "c2" }],
    ["someone waiting for approval", { ...member, role: "PENDING_MEMBER" }],
    ["a deactivated member", { ...member, isActive: false }],
  ])("refuses %s", async (_who, row) => {
    rows = [row];
    expect((await get()).status).toBe(404);
    expect(storage.getObject).not.toHaveBeenCalled();
  });

  it.each(["../c2/x.jpg", "%", "a.b.jpg", ""])("refuses the odd name %j before looking anything up", async (file) => {
    expect((await get(file)).status).toBe(404);
    expect((await get("a.jpg", `c1/${file}`)).status).toBe(404);
    expect(db.membership.findFirst).not.toHaveBeenCalled();
    expect(storage.getObject).not.toHaveBeenCalled();
  });

  it("refuses a file that is not an image", async () => {
    storage.getObject.mockResolvedValue(new Response("x", { headers: { "content-type": "text/html" } }));
    expect((await get()).status).toBe(404);
  });
});

describe("profile photo addresses", () => {
  it("turns an address in the old public storage into the new one", () => {
    expect(profileImageSrc(OLD)).toBe("/api/profile-images/c1/old.jpg?t=123");
    expect(profileImageKey(OLD)).toBe("profiles/c1/old.jpg");
  });

  it("keeps new addresses", () => {
    const url = profileImageUrl("profiles/c1/a.jpg");
    expect(url).toBe("/api/profile-images/c1/a.jpg");
    expect(profileImageSrc(url)).toBe(url);
    expect(profileImageKey(url)).toBe("profiles/c1/a.jpg");
  });

  it("leaves Google photos and empty ones alone", () => {
    expect(profileImageSrc(GOOGLE)).toBe(GOOGLE);
    expect(profileImageKey(GOOGLE)).toBeNull();
    expect(profileImageSrc(null)).toBeNull();
  });
});

describe("changing a profile photo", () => {
  const withPhoto = (profileImage: string | null) =>
    db.user.findUnique.mockResolvedValue({
      id: "u1",
      memberships: [{ id: "m1", chapterId: "c1", profile: { id: "p1", profileImage } }],
      profiles: [{ id: "p1", profileImage }],
    });

  beforeEach(() => {
    uploads.finishUpload.mockResolvedValue({ key: "profiles/c1/new.jpg" });
  });

  it("saves the new address, then deletes the photo it replaces", async () => {
    withPhoto(OLD);
    const response = await savePhoto(post({ uploadId: "id", fileName: "me.jpg" }), slug);
    expect(await response.json()).toEqual({ success: true, profileImage: "/api/profile-images/c1/new.jpg" });
    expect(uploads.finishUpload).toHaveBeenCalledWith({ chapterId: "c1", userId: "u1", kind: "profile" }, "id", "me.jpg");
    expect(db.profile.upsert.mock.calls[0][0].update).toEqual({ profileImage: "/api/profile-images/c1/new.jpg" });
    expect(storage.deleteObject.mock.calls).toEqual([["profiles/c1/old.jpg"]]);
  });

  it("keeps the old photo when the new one could not be saved", async () => {
    withPhoto(OLD);
    db.profile.upsert.mockRejectedValue(new Error("down"));
    expect((await savePhoto(post({ uploadId: "id", fileName: "me.jpg" }), slug)).status).toBe(500);
    expect(storage.deleteObject.mock.calls).toEqual([["profiles/c1/new.jpg"]]);
  });

  it("removes the photo, even when storage can't delete the file", async () => {
    withPhoto(OLD);
    storage.deleteObject.mockRejectedValue(new Error("down"));
    expect((await removePhoto(post({}), slug)).status).toBe(200);
    expect(db.profile.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { profileImage: null } });
    expect(storage.deleteObject).toHaveBeenCalledWith("profiles/c1/old.jpg");
  });

  it("does not try to delete a Google photo", async () => {
    withPhoto(GOOGLE);
    await removePhoto(post({}), slug);
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it("passes on why an upload was refused", async () => {
    withPhoto(null);
    uploads.finishUpload.mockRejectedValue(new UploadError("Too big"));
    const response = await savePhoto(post({ uploadId: "id", fileName: "me.jpg" }), slug);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Too big" });
  });
});

describe("saving a logo or gallery photo", () => {
  beforeEach(() => {
    requireChapterAdmin.mockResolvedValue({ user: { id: "u1" }, chapter: { id: "c1" } });
    uploads.saveChapterFile.mockResolvedValue({ path: "c1/new.png" });
    db.membership.findFirst.mockResolvedValue({ role: "ADMIN" });
  });

  it("saves a logo and deletes the one it replaces", async () => {
    db.chapter.findUnique.mockResolvedValue({ logoUrl: "/api/chapter-images/c1/old.png" });
    db.chapter.update.mockImplementation(async ({ data }) => data);
    const response = await saveLogo(post({ uploadId: "id", fileName: "logo.png" }), slug);
    expect((await response.json()).logoUrl).toBe("/api/chapter-images/c1/new.png");
    expect(uploads.saveChapterFile).toHaveBeenCalledWith(
      { chapterId: "c1", userId: "u1", kind: "logo" },
      { uploadId: "id", fileName: "logo.png", folder: "/logos" }
    );
    expect(storage.deleteObject).toHaveBeenCalledWith("c1/old.png");
  });

  it("saves a gallery photo with its caption", async () => {
    db.chapter.findUnique.mockResolvedValue({ id: "c1" });
    db.galleryImage.create.mockImplementation(async ({ data }) => data);
    const response = await saveGalleryPhoto(post({ uploadId: "id", fileName: "a.png", caption: "Hi" }), slug);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ url: "/api/chapter-images/c1/new.png", caption: "Hi", chapterId: "c1" });
  });

  it("says when the chapter is out of storage", async () => {
    db.chapter.findUnique.mockResolvedValue({ id: "c1" });
    uploads.saveChapterFile.mockRejectedValue(new UploadError("Full", 402));
    for (const save of [saveLogo, saveGalleryPhoto]) {
      const response = await save(post({ uploadId: "id", fileName: "a.png" }), slug);
      expect(response.status).toBe(402);
      expect(await response.json()).toEqual({ error: "Full" });
    }
  });
});

it("leaves profile photos to their own route, which checks the chapter", async () => {
  // To the middleware, /api/profile-images/... looks like the profile page of a chapter named "api"
  const matcher = (await import("@/middleware")).config.matcher.at(-1)!;
  const matches = (path: string) => new RegExp(`^${matcher}$`).test(path);
  expect(matches("/api/profile-images/c1/me.png")).toBe(false);
  expect(matches("/api/members/search")).toBe(true);
});
