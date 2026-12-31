import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

async function homePage(onlineDues: string) {
  vi.resetModules();
  vi.stubEnv("ONLINE_DUES_ENABLED", onlineDues);
  const { default: Home } = await import("@/app/page");
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<Home />), "text/html");
  return doc.body.textContent!;
}

describe("what the home page says about paying online", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["", "false"])("says it is off while the switch is %j", async (value) => {
    const text = await homePage(value);
    expect(text).toContain("Online payments are turned off right now.");
    expect(text).not.toMatch(/Stripe|pay online/);
  });

  it("says how it works once the switch is on", async () => {
    const text = await homePage("true");
    expect(text).toContain("Online payments go straight to your chapter.");
    expect(text).toContain("Paid plans are turned off right now.");
    expect(text).not.toMatch(/online payments (are|is) turned off|does not collect the money|Not yet\./i);
  });
});
