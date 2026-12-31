import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copyObject, deleteObject, signedUploadUrl } from "@/lib/storage";

const request = vi.fn();

beforeEach(() => {
  vi.stubEnv("R2_ACCOUNT_ID", "acct");
  vi.stubEnv("R2_ACCESS_KEY_ID", "id");
  vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret");
  vi.stubEnv("R2_BUCKET", "files");
  vi.stubGlobal("fetch", request.mockReset().mockImplementation(async () => new Response("<ok/>")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(["c1/../c2/a.png", "c1/..", "c1//a.png", "", "./c1/a.png"])("never reaches storage with the key %j", async (key) => {
  await expect(deleteObject(key)).rejects.toThrow("Not a storage key");
  expect(request).not.toHaveBeenCalled();
});

it("locks an upload link to one file type and size", async () => {
  const url = new URL(await signedUploadUrl("pending/a", { contentType: "image/png", size: 5 }, 900));
  expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
});

it("copies only the version we checked", async () => {
  await copyObject("pending/a", "c1/a.png", '"v1"', { contentType: "image/png" });
  expect(request.mock.calls[0][0].headers.get("x-amz-copy-source-if-match")).toBe('"v1"');
});
