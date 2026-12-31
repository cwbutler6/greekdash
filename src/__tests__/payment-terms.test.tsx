import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

async function termsPage(onlineDues: string) {
  vi.resetModules();
  vi.stubEnv("ONLINE_DUES_ENABLED", onlineDues);
  const { default: TermsPage } = await import("@/app/terms/page");
  return renderToStaticMarkup(<TermsPage />);
}

afterEach(() => vi.unstubAllEnvs());

describe("payment terms", () => {
  it("says online payments are off while they are off", async () => {
    const html = await termsPage("false");
    expect(html).toContain("Online payments are turned off right now");
    expect(html).not.toContain("Paying your chapter online");
  });

  it("explains online payments once they are on", async () => {
    const html = await termsPage("true");
    expect(html).toContain("Paying your chapter online");
    expect(html).toContain("If your chapter takes payments");
    expect(html).not.toContain("Online payments are turned off");
  });
});
