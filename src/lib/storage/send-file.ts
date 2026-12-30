import { uploadProblem, type UploadKind } from "./upload-rules";

/**
 * Browser side of an upload. Sends the file straight to storage and returns the
 * id our server needs to finish it. Throws an Error whose message is fit to show.
 */
export async function sendFile(
  chapterSlug: string,
  file: File,
  kind: UploadKind,
  onProgress?: (percent: number) => void
): Promise<string> {
  const problem = uploadProblem(kind, file.size, file.type || "application/octet-stream");
  if (problem) throw new Error(problem);

  const response = await fetch(`/api/chapters/${chapterSlug}/uploads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, size: file.size, contentType: file.type }),
  });
  const started = await response.json().catch(() => null);
  if (!response.ok || !started?.uploadUrl) {
    throw new Error(started?.error || "The upload could not start. Please try again.");
  }

  // XMLHttpRequest, because fetch can't report how much has been sent
  await new Promise<void>((resolve, reject) => {
    const lost = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", started.uploadUrl);
    xhr.setRequestHeader("Content-Type", started.contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : lost());
    xhr.onerror = lost;
    xhr.send(file);
  });
  return started.uploadId;
}
