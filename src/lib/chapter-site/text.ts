/** Plain text from the editor's HTML, for search results and for telling whether it is empty */
export function plainText(html: string): string {
  return html.replace(/<[^>]*>|&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

/** An emptied editor still gives "<p></p>" */
export const hasText = (html: string) => plainText(html) !== "";

/** The address of an extra page, from its title: "Our scholarships" becomes "our-scholarships" */
export function pageSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
}
