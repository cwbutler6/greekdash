import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, storage } = vi.hoisted(() => ({
  db: {
    chapter: { findUnique: vi.fn(), updateMany: vi.fn() },
    membership: { findFirst: vi.fn() },
    file: { findUnique: vi.fn(), aggregate: vi.fn(), create: vi.fn(), delete: vi.fn() },
    galleryImage: { deleteMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  },
  storage: {
    headObject: vi.fn(),
    copyObject: vi.fn(),
    deleteObject: vi.fn(),
    signedDownloadUrl: vi.fn(),
    signedUploadUrl: vi.fn(),
  },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/storage", () => storage);
vi.mock("@/lib/storage/index", () => storage);

import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { DELETE } from "@/app/api/chapters/[chapterSlug]/files/[fileId]/delete/route";
import { GET } from "@/app/api/chapters/[chapterSlug]/files/[fileId]/download/route";
import { POST } from "@/app/api/chapters/[chapterSlug]/files/upload/route";

const uploadId = "0b7c1c5e-3a52-4a55-9a43-0a7a3f1f8f10";
const pending = `pending/c1/u1/file/${uploadId}`;
const saved = { id: "f1", name: "minutes.pdf", path: "c1/a.pdf", size: 10, uploaderId: "u1", chapterId: "c1" };

const params = Promise.resolve({ chapterSlug: "alpha", fileId: "f1" });
const upload = (body: unknown = { uploadId, fileName: "minutes.pdf", folderPath: "/minutes/2026/" }) =>
  POST(new NextRequest("http://localhost/", { method: "POST", body: JSON.stringify(body) }), { params });
const download = () => GET(new NextRequest("http://localhost/"), { params });
const remove = () => DELETE(new NextRequest("http://localhost/", { method: "DELETE" }), { params });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: "u1" } });
  db.chapter.findUnique.mockResolvedValue({ id: "c1", subscription: null });
  db.membership.findFirst.mockResolvedValue({ role: "MEMBER", chapterId: "c1" });
  db.file.aggregate.mockResolvedValue({ _sum: { size: 0 } });
  db.file.create.mockImplementation(async ({ data }) => ({ id: "f1", ...data }));
  db.file.findUnique.mockResolvedValue(saved);
  db.auditLog.create.mockResolvedValue({});
  db.$transaction.mockImplementation((work) => work(db));
  storage.headObject.mockResolvedValue({ size: 10, contentType: "application/pdf", etag: '"v1"' });
  storage.deleteObject.mockResolvedValue(undefined);
  storage.signedDownloadUrl.mockResolvedValue("https://storage.test/signed");
});

describe.each([
  ["upload", () => upload()],
  ["download", download],
  ["delete", remove],
])("%s", (_name, call) => {
  const expectUntouched = () => {
    for (const action of Object.values(storage)) expect(action).not.toHaveBeenCalled();
    expect(db.file.create).not.toHaveBeenCalled();
    expect(db.file.delete).not.toHaveBeenCalled();
  };

  it("refuses someone who is signed out", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expectUntouched();
  });

  it("refuses someone who is not a member", async () => {
    db.membership.findFirst.mockResolvedValue(null);
    expect((await call()).status).toBe(403);
    expectUntouched();
  });
});

describe("finishing an upload", () => {
  it("saves the file in its folder, under its own name, and logs it", async () => {
    const response = await upload();
    expect(response.status).toBe(200);
    expect((await response.json()).file).toMatchObject({
      name: "minutes.pdf",
      displayPath: "/minutes/2026",
      size: 10,
      uploaderId: "u1",
    });
    expect(storage.copyObject).toHaveBeenCalledWith(pending, expect.stringMatching(/^c1\/[0-9a-f-]{36}\.pdf$/), '"v1"', {
      contentType: "application/pdf",
      downloadName: "minutes.pdf",
    });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "UPLOAD_FILE",
      metadata: { fileName: "minutes.pdf", path: "/minutes/2026", fileSize: 10 },
    });
  });

  it("says so when the chapter's storage is full", async () => {
    db.file.aggregate.mockResolvedValue({ _sum: { size: Number.MAX_SAFE_INTEGER - 100 } });
    const response = await upload();
    expect(response.status).toBe(402);
    expect((await response.json()).error).toContain("used all its storage");
    expect(storage.deleteObject).toHaveBeenCalledWith(pending);
    expect(storage.deleteObject).toHaveBeenCalledWith(storage.copyObject.mock.calls[0][1]);
    expect(db.file.create).not.toHaveBeenCalled();
  });

  it.each([undefined, "../../c2/secret", 7])("refuses the upload id %s", async (badId) => {
    expect((await upload({ uploadId: badId, fileName: "minutes.pdf" })).status).toBe(400);
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(db.file.create).not.toHaveBeenCalled();
  });

  it("refuses an upload id with no file behind it", async () => {
    storage.headObject.mockResolvedValue(null);
    expect((await upload()).status).toBe(400);
    expect(db.file.create).not.toHaveBeenCalled();
  });

  it("refuses a request with nothing in it", async () => {
    expect((await upload(null)).status).toBe(400);
  });
});

it("gives a member a link that lasts two minutes", async () => {
  const response = await download();
  expect(await response.json()).toEqual({ url: "https://storage.test/signed" });
  expect(storage.signedDownloadUrl).toHaveBeenCalledWith("c1/a.pdf", 120, "minutes.pdf");
});

describe("deleting a file", () => {
  it("removes the stored file and its record", async () => {
    expect((await remove()).status).toBe(200);
    expect(storage.deleteObject).toHaveBeenCalledWith("c1/a.pdf");
    expect(db.file.delete).toHaveBeenCalledWith({ where: { id: "f1" } });
  });

  it("keeps the record when storage refuses", async () => {
    storage.deleteObject.mockRejectedValue(new Error("Storage could not delete a file (500)"));
    const response = await remove();
    expect(response.status).toBe(502);
    expect((await response.json()).error).toBe("The file could not be deleted. Please try again.");
    expect(db.file.delete).not.toHaveBeenCalled();
    expect(db.galleryImage.deleteMany).not.toHaveBeenCalled();
    expect(db.chapter.updateMany).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });
});
