export type AppScreen = "/" | "/events" | "/dues" | "/requests";

/** The app's screen for a page on the site. Notifications carry the page's address. */
export function screenForPath(path: unknown): { slug: string; screen: AppScreen } | null {
  const match = typeof path === "string" && path.match(/^\/([a-z0-9-]+)\/(?:admin|portal)(?:\/([a-z-]+))?/);
  if (!match) return null;
  const [, slug, page] = match;
  const screens: Record<string, AppScreen> = { events: "/events", finance: "/dues", pending: "/requests" };
  return { slug, screen: screens[page] ?? "/" };
}
