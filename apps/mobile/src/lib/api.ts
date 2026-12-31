import { createApi } from "@greekdash/shared/api";
import { SITE_URL } from "./config";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

let token: string | null = null;
let onSignedOut = () => {};

export const setApiToken = (next: string | null) => {
  token = next;
};
export const currentApiToken = () => token;
/** Called when the site no longer accepts the phone's sign-in. */
export const setSignedOutHandler = (handler: () => void) => {
  onSignedOut = handler;
};

export const api = createApi(async (path, { method = "GET", body } = {}) => {
  const sentToken = token;
  let response: Response;
  try {
    response = await fetch(`${SITE_URL}${path}`, {
      method,
      credentials: "omit", // The token is the only sign-in. No cookies on the phone.
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(sentToken && { Authorization: `Bearer ${sentToken}` }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError("Can't reach GreekDash. Check your connection and try again.", 0);
  }

  const data = await response.json().catch(() => null);
  if (response.status === 401 && sentToken && sentToken === token) onSignedOut();
  if (!response.ok || data === null) {
    throw new ApiError(
      data?.error ?? data?.message ?? "Something went wrong. Please try again.",
      response.status
    );
  }
  return data;
});

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";
