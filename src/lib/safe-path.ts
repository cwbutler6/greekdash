/**
 * Returns the path if it stays on this site, or null. Use it before sending
 * someone to an address that came from a link.
 */
export function safePath(path?: string | null): string | null {
  return path && /^\/(?![/\\])/.test(path) ? path : null;
}
