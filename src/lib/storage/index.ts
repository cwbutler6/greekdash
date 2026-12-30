import { AwsClient } from "aws4fetch";

/**
 * File storage: one private Cloudflare R2 bucket, reached through its S3 API.
 * Nothing in it is public. People see a file through a short-lived signed link
 * or one of our own image addresses, after we check they may.
 */
function settings() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_ENDPOINT } = process.env;
  const endpoint = R2_ENDPOINT || (R2_ACCOUNT_ID && `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`);
  if (!endpoint || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error("File storage is not set up: the R2_ environment variables are missing");
  }
  return {
    bucket: R2_BUCKET,
    base: `${endpoint}/${R2_BUCKET}/`,
    client: new AwsClient({
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      service: "s3",
      region: "auto",
      retries: 2,
    }),
  };
}

const encodeKey = (key: string) => key.split("/").map(encodeURIComponent).join("/");

/** Makes the browser save the file under its own name instead of opening it. */
function attachment(fileName: string): string {
  const plain = fileName.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  const full = encodeURIComponent(fileName.toWellFormed()).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return `attachment; filename="${plain}"; filename*=UTF-8''${full}`;
}

interface FileDetails {
  contentType: string;
  /** Set for files people download; leave out for pictures we show on a page. */
  downloadName?: string;
}

const detailHeaders = ({ contentType, downloadName }: FileDetails): Record<string, string> => ({
  "Content-Type": contentType,
  ...(downloadName && { "Content-Disposition": attachment(downloadName) }),
});

async function send(key: string, init: RequestInit): Promise<Response> {
  const { client, base } = settings();
  return client.fetch(base + encodeKey(key), { cache: "no-store", ...init });
}

async function failed(action: string, response: Response): Promise<Error> {
  return new Error(`Storage could not ${action} (${response.status}): ${(await response.text()).slice(0, 300)}`);
}

/** The stored file, or null when there is none. The body streams. */
export async function getObject(key: string): Promise<Response | null> {
  const response = await send(key, { method: "GET" });
  if (response.status === 404) return null;
  if (!response.ok) throw await failed("read a file", response);
  return response;
}

/** For when the answer leaves the size out, which can happen to files sent compressed. */
async function sizeOf(key: string): Promise<number> {
  const response = await send(key, { method: "GET", headers: { Range: "bytes=0-0" } });
  await response.body?.cancel();
  const size = response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
  if (!size) throw new Error(`Storage did not say how big a file is (${response.status})`);
  return Number(size);
}

export async function headObject(key: string): Promise<{ size: number; contentType: string } | null> {
  const response = await send(key, { method: "HEAD" });
  if (response.status === 404) return null;
  if (!response.ok) throw await failed("look up a file", response);
  const length = response.headers.get("content-length");
  return {
    size: length === null ? await sizeOf(key) : Number(length),
    contentType: response.headers.get("content-type") ?? "",
  };
}

export async function putObject(key: string, body: ArrayBuffer | Uint8Array<ArrayBuffer>, details: FileDetails) {
  const response = await send(key, { method: "PUT", body, headers: detailHeaders(details) });
  if (!response.ok) throw await failed("save a file", response);
}

export async function copyObject(from: string, to: string, details: FileDetails) {
  const response = await send(to, {
    method: "PUT",
    headers: {
      ...detailHeaders(details),
      "x-amz-copy-source": `/${settings().bucket}/${encodeKey(from)}`,
      "x-amz-metadata-directive": "REPLACE",
    },
  });
  // A copy can answer 200 and still carry an error in its body
  const body = await response.text();
  if (!response.ok || body.includes("<Error>")) {
    throw new Error(`Storage could not copy a file (${response.status}): ${body.slice(0, 300)}`);
  }
}

/** Deleting a file that is already gone is fine. */
export async function deleteObject(key: string) {
  const response = await send(key, { method: "DELETE" });
  if (!response.ok && response.status !== 404) throw await failed("delete a file", response);
}

async function signedUrl(
  key: string,
  seconds: number,
  method: "GET" | "PUT",
  { headers, query = "" }: { headers?: Record<string, string>; query?: string } = {}
) {
  const { client, base } = settings();
  const signed = await client.sign(`${base}${encodeKey(key)}?X-Amz-Expires=${seconds}${query}`, {
    method,
    headers,
    aws: { signQuery: true, allHeaders: true },
  });
  return signed.url;
}

/** Saves under the name given here, so a renamed file downloads under its new name. */
export const signedDownloadUrl = (key: string, seconds: number, fileName: string) =>
  signedUrl(key, seconds, "GET", {
    query: `&response-content-disposition=${encodeURIComponent(attachment(fileName))}`,
  });

/** The browser must send this same content type with the file. */
export const signedUploadUrl = (key: string, contentType: string, seconds: number) =>
  signedUrl(key, seconds, "PUT", { headers: { "Content-Type": contentType } });
