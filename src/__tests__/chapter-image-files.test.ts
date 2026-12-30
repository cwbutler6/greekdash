import { beforeEach, describe, expect, it, vi } from "vitest";

const { deleteObject, deleteMany } = vi.hoisted(() => ({ deleteObject: vi.fn(), deleteMany: vi.fn() }));
vi.mock("@/lib/storage/index", () => ({ deleteObject }));
vi.mock("@/lib/db", () => ({ prisma: { file: { deleteMany } } }));

import { deleteChapterImageFile } from "@/lib/storage/chapter-image-files";

const url = "/api/chapter-images/chapter-1/a.png";

beforeEach(() => vi.resetAllMocks());

describe("deleting a logo or gallery photo", () => {
  it("removes the stored file and its record", async () => {
    await deleteChapterImageFile("chapter-1", url);
    expect(deleteObject).toHaveBeenCalledWith("chapter-1/a.png");
    expect(deleteMany).toHaveBeenCalledTimes(1);
  });

  it("finds the file behind an address saved with a query", async () => {
    await deleteChapterImageFile("chapter-1", "https://x.supabase.co/chapter-files/chapter-1/a.png?t=1");
    expect(deleteObject).toHaveBeenCalledWith("chapter-1/a.png");
  });

  it("leaves pictures from elsewhere alone", async () => {
    await deleteChapterImageFile("chapter-1", "https://example.com/a.png");
    await deleteChapterImageFile("chapter-1", null);
    await deleteChapterImageFile("chapter-1", "x/chapter-1/../chapter-2/a.png");
    await deleteChapterImageFile("chapter-1", "x/chapter-1/..");
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it("keeps the record when the stored file could not be deleted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    deleteObject.mockRejectedValue(new Error("down"));
    await deleteChapterImageFile("chapter-1", url);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});
