import { beforeEach, describe, expect, it, vi } from "vitest";

const { remove, deleteMany } = vi.hoisted(() => ({ remove: vi.fn(), deleteMany: vi.fn() }));
vi.mock("@/lib/supabase/server/index", () => ({
  supabaseAdmin: { storage: { from: () => ({ remove }) } },
}));
vi.mock("@/lib/db", () => ({ prisma: { file: { deleteMany } } }));

import { deleteChapterImageFile } from "@/lib/supabase/server/chapter-image-files";

const url = "/api/files/chapter-1/gallery/a.png";

beforeEach(() => vi.resetAllMocks());

describe("deleting a logo or gallery photo", () => {
  it("removes the stored file and its record", async () => {
    remove.mockResolvedValue({ error: null });
    await deleteChapterImageFile("chapter-1", url);
    expect(remove).toHaveBeenCalledWith(["chapter-1/gallery/a.png"]);
    expect(deleteMany).toHaveBeenCalledTimes(1);
  });

  it("keeps the record when the stored file could not be deleted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    remove.mockResolvedValue({ error: new Error("down") });
    await deleteChapterImageFile("chapter-1", url);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});
