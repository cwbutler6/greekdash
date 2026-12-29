type JsonRequest = {
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON, or as a form when it is FormData. */
  body?: unknown;
};

/**
 * Call one of our own API routes from the browser.
 * Throws an Error with the server's message when the request fails.
 */
export async function apiRequest<T = any>( // eslint-disable-line @typescript-eslint/no-explicit-any
  url: string,
  { method = 'POST', body }: JsonRequest = {}
): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(url, {
    method,
    headers: body === undefined || isForm ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`
    );
  }
  if (data === null) {
    // For example, a signed-out request that was redirected to the login page
    throw new Error('Unexpected response. Please refresh the page and try again.');
  }
  return data as T;
}
