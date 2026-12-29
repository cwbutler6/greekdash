import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());

it("reports a failed send instead of crashing when the email key is missing", async () => {
  vi.resetModules();
  vi.stubEnv("RESEND_API_KEY", "");
  const { sendEmail } = await import("@/lib/mail");
  const result = await sendEmail("a@example.com", "chapterInvite", { chapterName: "Abc" });
  expect(result.success).toBe(false);
});
