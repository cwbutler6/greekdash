import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/api-client';

const respond = (body: string, status = 200) => {
  const fetchMock = vi.fn(async (..._args: [string, RequestInit?]) => new Response(body, { status })); // eslint-disable-line @typescript-eslint/no-unused-vars
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('apiRequest', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends JSON and returns the reply', async () => {
    const fetchMock = respond('{"ok":true}');
    await expect(apiRequest('/api/x', { body: { a: 1 } })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/x', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('leaves the content type to the browser for file uploads', async () => {
    const fetchMock = respond('{}');
    const form = new FormData();
    await apiRequest('/api/x', { body: form });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: undefined, body: form });
  });

  it("throws the server's message", async () => {
    respond('{"error":"File is too large"}', 400);
    await expect(apiRequest('/api/x')).rejects.toThrow('File is too large');
  });

  it('throws when the reply is a web page instead of data', async () => {
    respond('<html>login</html>');
    await expect(apiRequest('/api/x')).rejects.toThrow('Unexpected response');
  });
});
