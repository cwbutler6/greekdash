import sanitizeHtml from "sanitize-html";

/** Keeps the formatting our text editor makes and drops everything else, scripts included. */
export function cleanPublicHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "strong", "em", "u", "s", "code", "pre", "blockquote", "hr",
      "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "a",
    ],
    allowedAttributes: { a: ["href", "target", "rel", "class"], ol: ["start"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    transformTags: { a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow" }) },
  });
}
