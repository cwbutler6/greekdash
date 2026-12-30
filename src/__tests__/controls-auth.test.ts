import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getToken, getSession, db } = vi.hoisted(() => ({
  getToken: vi.fn(),
  getSession: vi.fn(),
  db: {
    chapter: { findFirst: vi.fn() },
    membership: { findFirst: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("next-auth/jwt", () => ({ getToken }));
vi.mock("next-auth/middleware", () => ({ withAuth: (fn: unknown) => fn }));
vi.mock("@/lib/auth", () => ({ getSession }));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/notify-admins", () => ({ notifyChapterAdmins: vi.fn() }));

import middleware from "@/middleware";
import { joinChapterForSocialUser } from "@/app/actions/auth";

const visit = async (path: string) => {
  const run = middleware as unknown as (r: NextRequest) => Promise<Response>;
  const res = await run(new NextRequest(`http://localhost${path}`));
  return res.headers.get("location")?.replace("http://localhost", "") ?? res.status;
};

describe("signed-out visitors", () => {
  beforeEach(() => getToken.mockResolvedValue(null));

  it("can open a chapter's donation page, but not its donation records", async () => {
    expect(await visit("/abc/donations")).toBe(200);
    expect(await visit("/abc/admin/finance/donations")).toContain("/login");
    expect(await visit("/api/chapters/abc/donations/campaigns")).toBe("/login");
  });

  it("can send feedback", async () => {
    expect(await visit("/api/feedback")).toBe(200);
  });

  it("are brought back to the page they wanted, filters included", async () => {
    expect(await visit("/abc/admin/members?role=ADMIN")).toBe(
      `/login?callbackUrl=${encodeURIComponent("/abc/admin/members?role=ADMIN")}`
    );
  });
});

describe("asking to join while signed in", () => {
  const ask = (chapterSlug: string, joinCode: string) => {
    const form = new FormData();
    form.set("chapterSlug", chapterSlug);
    form.set("joinCode", joinCode);
    return joinChapterForSocialUser(form);
  };
  beforeEach(() => {
    getSession.mockResolvedValue({ user: { id: "u1", name: "Pat", email: "pat@test.com" } });
    db.chapter.findFirst.mockResolvedValue({ id: "c1", slug: "abc", name: "ABC" });
  });

  it("says what is missing", async () => {
    expect(await ask("abc", "")).toEqual({ error: "Join code is required" });
  });

  it("tells a deactivated member to ask an admin", async () => {
    db.membership.findFirst.mockResolvedValue({ isActive: false });
    expect(await ask("abc", "CODE")).toEqual({ error: expect.stringContaining("turned off") });
    expect(db.membership.create).not.toHaveBeenCalled();
  });
});
