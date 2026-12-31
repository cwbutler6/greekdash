import { prisma } from "@/lib/db";
import { FOLDER_PLACEHOLDER } from "@/lib/folder-path";
import { deleteObject, headObject, putObject } from "@/lib/storage";

/**
 * Copies every stored file from Supabase Storage to Cloudflare R2, under the
 * same key. It never changes Supabase or our database, and it skips what R2
 * already has, so it is safe to run again. The production build runs it.
 * It prints object keys only, never names or addresses.
 */
export interface StoredFile {
  bucket: "chapter-files" | "profile-images";
  key: string;
  /** Known for files with a record; otherwise we use what Supabase says. */
  contentType?: string;
  /** Set for files people download; left out for pictures we show on a page. */
  downloadName?: string;
}

/** Where the logo and gallery uploads record their pictures */
const PICTURE_FOLDERS = ["/logos", "/gallery"];
const AT_ONCE = 8;

/** The shape of every key our site ever gave out: <chapter>/<name> or profiles/<chapter>/<name> */
const OUR_KEY = /^(profiles\/)?[\w-]+\/[^/]{1,200}$/;
const isOurKey = (key: string) => OUR_KEY.test(key) && !/^\.+$/.test(key.slice(key.lastIndexOf("/") + 1));

/** The object key inside a saved address, without its "?t=..." ending. */
function keyIn(address: string | null, prefix: RegExp): string | null {
  const key = address?.split(/[?#]/)[0].match(prefix)?.[1];
  if (!key) return null;
  let decoded = key;
  try {
    decoded = decodeURI(key);
  } catch {
    // Not encoded: use it as it is
  }
  return isOurKey(decoded) ? decoded : null;
}

const chapterImageKey = (address: string | null) => keyIn(address, /\/(?:chapter-files|api\/chapter-images)\/(.+)$/);
const profileImageKey = (address: string | null) =>
  keyIn(address, /\/storage\/v1\/object\/public\/profile-images\/(.+)$/);

export type Database = {
  file: Pick<typeof prisma.file, "findMany">;
  chapter: Pick<typeof prisma.chapter, "findMany">;
  galleryImage: Pick<typeof prisma.galleryImage, "findMany">;
  profile: Pick<typeof prisma.profile, "findMany">;
};

/** Every file our database points at, once each. */
export async function listFiles(db: Database): Promise<StoredFile[]> {
  const [files, chapters, photos, profiles] = await Promise.all([
    db.file.findMany({
      where: { name: { not: FOLDER_PLACEHOLDER } },
      select: { name: true, path: true, displayPath: true, mimeType: true },
    }),
    db.chapter.findMany({ where: { logoUrl: { not: null } }, select: { logoUrl: true } }),
    db.galleryImage.findMany({ select: { url: true } }),
    db.profile.findMany({ where: { profileImage: { not: null } }, select: { profileImage: true } }),
  ]);

  const found = new Map<string, StoredFile>();
  for (const { name, path, displayPath, mimeType } of files) {
    if (!isOurKey(path)) continue;
    found.set(path, {
      bucket: "chapter-files",
      key: path,
      contentType: mimeType,
      downloadName: PICTURE_FOLDERS.includes(displayPath) ? undefined : name,
    });
  }
  const add = (bucket: StoredFile["bucket"], key: string | null) => {
    if (key && !found.has(key)) found.set(key, { bucket, key });
  };
  for (const { logoUrl } of chapters) add("chapter-files", chapterImageKey(logoUrl));
  for (const { url } of photos) add("chapter-files", chapterImageKey(url));
  for (const { profileImage } of profiles) add("profile-images", profileImageKey(profileImage));
  return [...found.values()];
}

/** The file in Supabase, or null when Supabase has no such file. */
export type ReadOld = (file: StoredFile) => Promise<{ body: ArrayBuffer; contentType: string | null } | null>;

/** Reads from Supabase, or returns null when its variables were taken away. */
export function supabaseReader(env: Record<string, string | undefined>, request: typeof fetch = fetch): ReadOld | null {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: secret } = env;
  if (!url || !secret) return null;

  const ask = (path: string) =>
    request(`${url.replace(/\/+$/, "")}/storage/v1/${path}`, {
      headers: { Authorization: `Bearer ${secret}`, apikey: secret },
    });

  // With the wrong key Supabase says every file is missing, and lists no buckets.
  // Look at the list first, so a bad key stops us instead of leaving files behind.
  async function listBuckets(): Promise<string[]> {
    const response = await ask("bucket");
    const buckets = response.ok ? ((await response.json()) as { id: string }[]) : [];
    if (!buckets.length) throw new Error(`Supabase showed no buckets, so the key may be wrong (${response.status})`);
    return buckets.map(({ id }) => id);
  }
  let buckets: Promise<string[]> | undefined;

  return async ({ bucket, key }) => {
    buckets ??= listBuckets();
    if (!(await buckets).includes(bucket)) return null;

    const response = await ask(`object/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`);
    if (response.ok) return { body: await response.arrayBuffer(), contentType: response.headers.get("content-type") };

    // Supabase answers 400 or 404 for a missing file
    const problem = await response.text();
    if (response.status === 404 || (response.status === 400 && /not_found|NoSuchKey/.test(problem))) return null;
    throw new Error(`Supabase could not read a file (${response.status})`);
  };
}

export interface NewStorage {
  headObject: typeof headObject;
  putObject: typeof putObject;
  deleteObject: typeof deleteObject;
}

/** What went wrong, without the part after ":" that may hold addresses or keys. */
function reason(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  const code = (error.cause as { code?: unknown } | undefined)?.code;
  return error.message.split(":")[0].slice(0, 100) + (typeof code === "string" ? ` (${code})` : "");
}

export async function copyFiles(files: StoredFile[], readOld: ReadOld, storage: NewStorage) {
  const result = {
    copied: 0,
    alreadyThere: 0,
    missing: [] as string[],
    failed: [] as { key: string; reason: string }[],
  };

  async function copy(file: StoredFile) {
    if (await storage.headObject(file.key)) {
      result.alreadyThere++;
      return;
    }
    const old = await readOld(file);
    if (!old) {
      result.missing.push(file.key);
      return;
    }
    await storage.putObject(file.key, old.body, {
      contentType: file.contentType || old.contentType || "application/octet-stream",
      downloadName: file.downloadName,
    });
    const saved = await storage.headObject(file.key);
    if (saved?.size !== old.body.byteLength) {
      // Take the bad copy away, or the next run would skip it
      await storage.deleteObject(file.key);
      throw new Error("The copy has the wrong size");
    }
    result.copied++;
  }

  const waiting = [...files];
  async function worker() {
    for (let file = waiting.shift(); file; file = waiting.shift()) {
      try {
        await copy(file);
      } catch (error) {
        result.failed.push({ key: file.key, reason: reason(error) });
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return result;
}

/** Runs the whole copy and returns the exit code. */
export async function run(
  db: Database,
  storage: NewStorage,
  env: Record<string, string | undefined>,
  request?: typeof fetch
): Promise<number> {
  const readOld = supabaseReader(env, request);
  // How we end this step for good: take the variables out of Vercel once everything is over
  if (!readOld) {
    console.log("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set, so no files were copied.");
    return 0;
  }

  const files = await listFiles(db);
  const { copied, alreadyThere, missing, failed } = await copyFiles(files, readOld, storage);

  for (const key of missing) console.log(`Not in Supabase: ${key}`);
  for (const { key, reason } of failed) console.error(`Failed: ${key} - ${reason}`);
  console.log(
    `Files: ${files.length}. Copied: ${copied}. Already in R2: ${alreadyThere}. Not in Supabase: ${missing.length}. Failed: ${failed.length}.`
  );
  return failed.length ? 1 : 0;
}

if (process.argv[1]?.endsWith("copy-files-to-r2.ts")) {
  run(prisma, { headObject, putObject, deleteObject }, process.env)
    .catch((error) => {
      console.error(`The copy could not run: ${reason(error)}`);
      return 1;
    })
    .then(async (code) => {
      await prisma.$disconnect();
      process.exit(code);
    });
}
