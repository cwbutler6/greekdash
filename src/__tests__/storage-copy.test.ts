import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

import { listFiles, run, type Database, type NewStorage } from "../../scripts/copy-files-to-r2";

const env = { NEXT_PUBLIC_SUPABASE_URL: "https://old.example/", SUPABASE_SERVICE_ROLE_KEY: "top-secret" };
const OLD = "https://old.example/storage/v1/object/public";

function database(rows: { files?: object[]; logos?: string[]; photos?: string[]; profiles?: string[] }) {
  const table = (found: object[] = []) => ({ findMany: vi.fn().mockResolvedValue(found) });
  return {
    file: table(rows.files),
    chapter: table(rows.logos?.map((logoUrl) => ({ logoUrl }))),
    galleryImage: table(rows.photos?.map((url) => ({ url }))),
    profile: table(rows.profiles?.map((profileImage) => ({ profileImage }))),
  } as unknown as Database;
}

const file = (path: string, displayPath = "/", name = "Private name.pdf") => ({
  path, displayPath, name, mimeType: "application/pdf",
});

function newStorage() {
  const saved = new Map<string, { size: number; contentType: string; downloadName?: string }>();
  const storage = {
    headObject: vi.fn(async (key: string) => saved.get(key) ?? null),
    putObject: vi.fn(async (key: string, body: ArrayBuffer, details: { contentType: string; downloadName?: string }) => {
      saved.set(key, { size: body.byteLength, ...details });
    }),
    deleteObject: vi.fn(async (key: string) => void saved.delete(key)),
  };
  return { saved, storage: storage as unknown as NewStorage & typeof storage };
}

/** Answers like Supabase: "hello" for every file unless told otherwise */
const supabase = (answers: Record<string, () => Response> = {}, buckets = ["chapter-files", "profile-images"]) =>
  vi.fn(async (url: string) => {
    if (url.endsWith("/bucket")) return Response.json(buckets.map((id) => ({ id })));
    const key = Object.keys(answers).find((part) => url.endsWith(part));
    return key ? answers[key]() : new Response("hello", { headers: { "content-type": "image/png" } });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

const answer = (status: number, body: object) => () => Response.json(body, { status });
let printed: string[];

beforeEach(() => {
  printed = [];
  for (const method of ["log", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...line: unknown[]) => { printed.push(line.join(" ")); });
  }
});

describe("finding the files to copy", () => {
  it("names files people download, but not logos and gallery photos", async () => {
    const found = await listFiles(
      database({ files: [file("c1/a.pdf"), file("c1/b.png", "/logos"), file("c1/c.png", "/gallery")] })
    );
    expect(found.map((f) => [f.key, f.downloadName])).toEqual([
      ["c1/a.pdf", "Private name.pdf"],
      ["c1/b.png", undefined],
      ["c1/c.png", undefined],
    ]);
  });

  it("leaves out folder placeholders", async () => {
    const db = database({});
    await listFiles(db);
    expect(db.file.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { name: { not: ".folder_placeholder" } } })
    );
  });

  it("reads keys out of saved addresses and lists each file once", async () => {
    const found = await listFiles(
      database({
        files: [file("c1/logo.png", "/logos")],
        logos: [`${OLD}/chapter-files/c1/logo.png?t=1`, `${OLD}/chapter-files/c2/old.png?t=2`],
        photos: ["/api/chapter-images/c1/photo.png", "/gallery", "/api/chapter-images/../secret"],
        profiles: [
          `${OLD}/profile-images/profiles/c1/me%20x.png?t=3`,
          "https://lh3.googleusercontent.com/a/photo",
          "/api/profile-images/c1/new.png",
        ],
      })
    );
    expect(found.map((f) => `${f.bucket}:${f.key}`)).toEqual([
      "chapter-files:c1/logo.png",
      "chapter-files:c2/old.png",
      "chapter-files:c1/photo.png",
      "profile-images:profiles/c1/me x.png",
    ]);
  });
});

describe("copying", () => {
  it("copies once, then finds nothing left to do", async () => {
    const { saved, storage } = newStorage();
    const db = database({ files: [file("c1/a.pdf")], profiles: [`${OLD}/profile-images/profiles/c1/me.png?t=1`] });
    const request = supabase();

    expect(await run(db, storage, env, request)).toBe(0);
    expect(saved.get("c1/a.pdf")).toEqual({ size: 5, contentType: "application/pdf", downloadName: "Private name.pdf" });
    expect(saved.get("profiles/c1/me.png")).toEqual({ size: 5, contentType: "image/png" });
    expect(request).toHaveBeenCalledWith("https://old.example/storage/v1/object/chapter-files/c1/a.pdf", {
      headers: { Authorization: "Bearer top-secret", apikey: "top-secret" },
    });

    expect(await run(db, storage, env, request)).toBe(0);
    expect(request).toHaveBeenCalledTimes(3); // the bucket list and two files
    expect(storage.putObject).toHaveBeenCalledTimes(2);
  });

  it("lists files Supabase does not have and carries on", async () => {
    const { saved, storage } = newStorage();
    const request = supabase({
      "gone.pdf": answer(400, { statusCode: "404", error: "not_found", message: "Object not found" }),
      "lost.pdf": answer(404, {}),
    });
    const db = database({ files: [file("c1/gone.pdf"), file("c1/lost.pdf"), file("c1/a.pdf")] });

    expect(await run(db, storage, env, request)).toBe(0);
    expect([...saved.keys()]).toEqual(["c1/a.pdf"]);
    expect(printed).toContain("Not in Supabase: c1/gone.pdf");
    expect(printed).toContain("Not in Supabase: c1/lost.pdf");
  });

  it.each([
    ["a server error", answer(500, {})],
    ["a refused key", answer(400, { statusCode: "403", error: "Unauthorized", message: "Invalid signature" })],
    ["a missing bucket", answer(400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" })],
    ["a lost connection", () => { throw new TypeError("fetch failed: https://old.example top-secret"); }],
  ])("fails after finishing the rest on %s", async (_problem, bad) => {
    const { saved, storage } = newStorage();
    const db = database({ files: [file("c1/bad.pdf"), file("c1/a.pdf")] });

    expect(await run(db, storage, env, supabase({ "bad.pdf": bad }))).toBe(1);
    expect([...saved.keys()]).toEqual(["c1/a.pdf"]);
    expect(printed.join("\n")).toContain("Failed: c1/bad.pdf");
    expect(printed.join("\n")).not.toMatch(/top-secret|old\.example|Private name/);
  });

  it("fails when the key shows no buckets, instead of calling every file missing", async () => {
    const { storage } = newStorage();
    expect(await run(database({ files: [file("c1/a.pdf")] }), storage, env, supabase({}, []))).toBe(1);
    expect(printed.join("\n")).toContain("the key may be wrong");
  });

  it("counts files as missing when their bucket was never made", async () => {
    const { storage } = newStorage();
    const db = database({ files: [file("c1/a.pdf")] });
    expect(await run(db, storage, env, supabase({}, ["profile-images"]))).toBe(0);
    expect(printed).toContain("Not in Supabase: c1/a.pdf");
  });

  it("fails and removes a copy that has the wrong size", async () => {
    const { saved, storage } = newStorage();
    storage.putObject.mockImplementation(async (key) => void saved.set(key, { size: 1, contentType: "" }));
    expect(await run(database({ files: [file("c1/a.pdf")] }), storage, env, supabase())).toBe(1);
    expect(saved.size).toBe(0);
  });

  it("does nothing once the Supabase variables are gone", async () => {
    const { storage } = newStorage();
    expect(await run(database({ files: [file("c1/a.pdf")] }), storage, {})).toBe(0);
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(printed[0]).toContain("is not set");
  });

  it("skips made-up keys, so nobody can block a release with one", async () => {
    const { storage } = newStorage();
    const db = database({
      files: [file("c1/../c2/a.pdf")],
      photos: [`/chapter-files/${"x".repeat(1100)}`, "/chapter-files/c1/..", `/chapter-files/c1/${"x".repeat(1100)}`],
    });
    expect(await run(db, storage, env, supabase())).toBe(0);
    expect(storage.headObject).not.toHaveBeenCalled();
  });
});
