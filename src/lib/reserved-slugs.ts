// Chapter pages live at /<slug>, so a chapter can't take the name of a site page.
const RESERVED_SLUGS = new Set([
  "admin", "api", "delete-account", "error", "forgot-password", "images", "login", "privacy",
  "reset-password", "settings", "signup", "social-signup", "terms",
]);

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}
