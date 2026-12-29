import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hash } from "bcrypt";

const { getToken, getServerSession, db } = vi.hoisted(() => ({
  getToken: vi.fn(),
  getServerSession: vi.fn(),
  db: {
    invite: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    membership: { create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("next-auth/jwt", () => ({ getToken }));
vi.mock("next-auth/middleware", () => ({ withAuth: (fn: unknown) => fn }));
vi.mock("next-auth", () => ({ getServerSession, default: vi.fn() }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({ prisma: db }));

import middleware from "@/middleware";
import { POST as acceptInvite } from "@/app/api/invites/accept/route";
import { getInviteLink } from "@/lib/invites";

const visit = async (path: string, role?: string, headers = {}) => {
  getToken.mockResolvedValue(role ? { memberships: [{ chapterSlug: "abc", role }] } : null);
  const run = middleware as unknown as (r: NextRequest) => Promise<Response>;
  const res = await run(new NextRequest(`http://localhost${path}`, { headers }));
  return res.headers.get("location")?.replace("http://localhost", "") ?? res.status;
};

describe("who can reach what", () => {
  it.each([
    "/abc/join?token=x",
    "/api/chapters/abc/join",
    "/api/invites/validate?token=x",
    "/api/invites/accept",
  ])("lets signed-out people use %s", async (path) => {
    expect(await visit(path)).toBe(200);
  });

  it("still asks signed-out people to sign in for chapter data", async () => {
    expect(await visit("/abc/portal")).toBe("/login");
    expect(await visit("/api/chapters/abc/files")).toBe("/login");
  });

  it("holds people waiting for approval on the pending page", async () => {
    expect(await visit("/abc/portal", "PENDING_MEMBER")).toBe("/abc/pending");
    expect(await visit("/abc/admin", "PENDING_MEMBER")).toBe("/abc/pending");
    expect(await visit("/abc/pending", "PENDING_MEMBER")).toBe(200);
    expect(await visit("/api/chapters/abc/members", "PENDING_MEMBER")).toBe(403);
    expect(await visit("/api/chapters/abc/membership", "PENDING_MEMBER")).toBe(200);
  });

  it("keeps chapter data to that chapter's members", async () => {
    expect(await visit("/api/chapters/abc/files", "MEMBER")).toBe(200);
    expect(await visit("/api/chapters/other/files", "MEMBER")).toBe(403);
    expect(await visit("/api/chapters/abc/files", undefined, { referer: "http://x/api/auth/refresh-session" })).toBe("/login");
  });
});

describe("invites", () => {
  const accept = async (body: object) =>
    (await acceptInvite(new NextRequest("http://localhost/api/invites/accept", { method: "POST", body: JSON.stringify(body) }))).status;
  const body = { inviteToken: "t", email: "mia@example.com", fullName: "Mia Member", password: "Passw0rd1" };

  beforeEach(async () => {
    vi.clearAllMocks();
    const invite = {
      id: "i", token: "t", email: "mia@example.com", accepted: false, role: "MEMBER", chapterId: "c",
      expiresAt: new Date(Date.now() + 86400000), createdAt: new Date(), chapter: { id: "c", slug: "abc", name: "Abc" },
    };
    db.invite.findUnique.mockResolvedValue(invite);
    db.invite.findFirst.mockResolvedValue(invite);
    db.user.findUnique.mockResolvedValue({ id: "u", email: "mia@example.com", password: await hash("RealPass1", 4), memberships: [] });
    db.$transaction.mockResolvedValue({ user: { id: "u" }, membership: { id: "m" } });
    getServerSession.mockResolvedValue(null);
  });

  it("links to a page that exists", () => {
    vi.stubEnv("NEXTAUTH_URL", "https://example.com");
    expect(getInviteLink("abc", "t")).toBe("https://example.com/abc/join?token=t");
    vi.unstubAllEnvs();
  });

  it("does not let an invite link open an existing account", async () => {
    expect(await accept(body)).toBe(401);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("accepts an existing account with its password or when signed in", async () => {
    expect(await accept({ ...body, password: "RealPass1" })).toBeLessThan(300);
    getServerSession.mockResolvedValue({ user: { id: "u" } });
    expect(await accept({ inviteToken: "t", email: body.email })).toBeLessThan(300);
  });
});
