import { afterEach, describe, expect, it, vi } from "vitest";

async function load(value?: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_ONLINE_PAYMENTS_ENABLED", value ?? "");
  return import("@/lib/payments");
}

describe("online payments switch", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "", "false", "1", "TRUE"])("is off for %s", async (value) => {
    const { paymentsOffResponse } = await load(value);
    const res = paymentsOffResponse();
    expect(res?.status).toBe(503);
    expect((await res!.json()).error).toMatch(/turned off/);
  });

  it("is on only for true", async () => {
    const { paymentsOffResponse } = await load("true");
    expect(paymentsOffResponse()).toBeNull();
  });
});

describe("payment routes while payments are off", () => {
  const load = () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_ONLINE_PAYMENTS_ENABLED", "false");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubEnv("RESEND_API_KEY", "re_x");
    vi.stubEnv("DATABASE_URL", "postgresql://x:x@127.0.0.1:1/x");
  };
  afterEach(() => vi.unstubAllEnvs());

  const routes: [string, () => Promise<Record<string, unknown>>, string[]][] = [
    ["balance", () => import("@/app/api/chapters/[chapterSlug]/admin/stripe-balance/route"), ["GET"]],
    ["payouts", () => import("@/app/api/chapters/[chapterSlug]/admin/stripe-payouts/route"), ["GET", "POST"]],
    ["dues checkout", () => import("@/app/api/chapters/[chapterSlug]/finance/dues/checkout/route"), ["POST"]],
    ["dues payment link", () => import("@/app/api/chapters/[chapterSlug]/finance/dues/payments/[paymentId]/checkout/route"), ["POST"]],
    ["plan checkout", () => import("@/app/api/stripe/checkout/route"), ["POST"]],
    ["plan checkout form", () => import("@/app/api/stripe/create-checkout/route"), ["POST"]],
  ];

  it.each(routes)("%s answers 503", async (_name, importRoute, methods) => {
    load();
    const route = await importRoute();
    for (const method of methods) {
      const handler = route[method] as (req: Request, ctx: unknown) => Promise<Response>;
      const res = await handler(new Request("http://localhost/x", { method }), {
        params: Promise.resolve({ chapterSlug: "x", paymentId: "y" }),
      });
      expect(res.status).toBe(503);
    }
  });
});
