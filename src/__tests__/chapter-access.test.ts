import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getServerSession, getToken, requireAccess, db, service } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getToken: vi.fn(),
  requireAccess: vi.fn(),
  db: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    chapter: { findFirst: vi.fn() },
    membership: { findFirst: vi.fn(), findFirstOrThrow: vi.fn(), findUnique: vi.fn(), count: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    user: { findUnique: vi.fn() },
    changeRecord: { create: vi.fn() },
    event: { findMany: vi.fn(), count: vi.fn() },
  },
  service: { getUserDuesPayments: vi.fn(), getDuesPayments: vi.fn(), getExpenses: vi.fn() },
}));
vi.mock("next-auth", () => ({ getServerSession, default: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession }));
vi.mock("next-auth/jwt", () => ({ getToken }));
vi.mock("next-auth/middleware", () => ({ withAuth: (fn: unknown) => fn }));
vi.mock("@/lib/auth", () => ({
  authOptions: {},
  requireChapterAccess: requireAccess,
  requireChapterAdmin: requireAccess,
}));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/audit", () => ({ logAuditEntry: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/services/finance-service", () => ({ financeService: service }));

import middleware from "@/middleware";
import { logAuditEntry } from "@/lib/audit";
import { roleChangeProblem } from "@/lib/chapter-access";
import { GET as getDues } from "@/app/api/chapters/[chapterSlug]/finance/dues/route";
import { GET as getExpenses } from "@/app/api/chapters/[chapterSlug]/finance/expenses/route";
import { GET as getEvents } from "@/app/api/chapters/[chapterSlug]/events/route";
import { POST as updateRole } from "@/app/api/memberships/update-role/route";
import { POST as deactivate } from "@/app/api/memberships/deactivate/route";
import { POST as bulk } from "@/app/api/memberships/bulk/route";

const params = { params: Promise.resolve({ chapterSlug: "abc" }) };
const ask = (query = "") => new Request(`http://localhost/x${query}`);

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  getServerSession.mockResolvedValue({ user: { id: "me", email: "me@example.com" } });
});

describe("the check in front of chapter data", () => {
  const visit = async (path: string, role: string) => {
    getToken.mockResolvedValue({ memberships: [{ chapterSlug: "a-b", role }] });
    const run = middleware as unknown as (r: NextRequest) => Promise<Response>;
    return (await run(new NextRequest(`http://localhost${path}`))).status;
  };

  it("stops someone waiting for approval", async () => {
    expect(await visit("/api/chapters/a-b/finance/dues", "PENDING_MEMBER")).toBe(403);
    expect(await visit("/api/chapters/a-b/finance/dues", "MEMBER")).toBe(200);
  });
});

describe("chapter routes", () => {
  it("only looks up chapters the person is an active, approved member of", async () => {
    db.chapter.findFirst.mockResolvedValue(null);
    expect((await getDues(ask(), params)).status).toBe(404);
    expect((await getEvents(ask(), params)).status).toBe(404);
    for (const [query] of db.chapter.findFirst.mock.calls) {
      expect(query.where.memberships.some).toEqual({
        userId: "me",
        isActive: true,
        role: { in: ["MEMBER", "ADMIN", "OWNER"] },
      });
    }
  });

  it("gives a member their own dues and nobody else's", async () => {
    db.chapter.findFirst.mockResolvedValue({ id: "c", memberships: [{ role: "MEMBER" }] });
    service.getUserDuesPayments.mockResolvedValue([]);
    expect((await getDues(ask(), params)).status).toBe(200);
    expect(service.getUserDuesPayments).toHaveBeenCalledWith("me", "c");
    expect(service.getDuesPayments).not.toHaveBeenCalled();
    expect((await getDues(ask("?userId=other"), params)).status).toBe(403);
    expect((await getDues(ask("?stats=true"), params)).status).toBe(403);
  });

  it("still gives an admin everyone's dues", async () => {
    db.chapter.findFirst.mockResolvedValue({ id: "c", memberships: [{ role: "ADMIN" }] });
    service.getDuesPayments.mockResolvedValue([]);
    expect((await getDues(ask(), params)).status).toBe(200);
    expect(service.getDuesPayments).toHaveBeenCalledWith("c");
  });

  it("asks for an active admin before showing expenses", async () => {
    db.membership.findFirst.mockResolvedValue(null);
    expect((await getExpenses(ask(), params)).status).toBe(403);
    expect(db.membership.findFirst.mock.calls[0][0].where).toMatchObject({
      isActive: true,
      role: { in: ["ADMIN", "OWNER"] },
    });
  });
});

describe("changing roles", () => {
  const change = (actorRole: string, currentRole: string, newRole: string, otherActiveOwners = 0) =>
    roleChangeProblem({ actorRole, currentRole, newRole, otherActiveOwners });

  it("lets admins manage members and admins, but not owners", () => {
    expect(change("ADMIN", "MEMBER", "ADMIN")).toBeNull();
    expect(change("ADMIN", "ADMIN", "MEMBER")).toBeNull();
    expect(change("ADMIN", "ADMIN", "OWNER")).toBeTruthy();
    expect(change("ADMIN", "OWNER", "MEMBER", 1)).toBeTruthy();
    expect(change("MEMBER", "MEMBER", "ADMIN")).toBeTruthy();
    expect(change("OWNER", "MEMBER", "PENDING_MEMBER")).toBeTruthy();
  });

  it("lets an owner hand over, and always keeps one owner", () => {
    expect(change("OWNER", "MEMBER", "OWNER")).toBeNull();
    expect(change("OWNER", "OWNER", "MEMBER", 1)).toBeNull();
    expect(change("OWNER", "OWNER", "MEMBER", 0)).toBeTruthy();
  });

  const sendRole = (memberId: string, role: string) => {
    const body = new FormData();
    body.set("memberId", memberId);
    body.set("role", role);
    body.set("chapterSlug", "abc");
    return updateRole(new NextRequest("http://localhost/x", { method: "POST", body }));
  };

  it("stops an admin making themselves owner", async () => {
    requireAccess.mockResolvedValue({ membership: { id: "m", role: "ADMIN" } });
    db.membership.findUnique.mockResolvedValue({ id: "m", role: "ADMIN", chapterId: "c", chapter: { slug: "abc" }, user: { name: "Mia" } });
    db.membership.findFirst.mockResolvedValue({ role: "ADMIN" });
    db.membership.findFirstOrThrow.mockResolvedValue({ role: "ADMIN" });
    db.membership.count.mockResolvedValue(1);
    expect((await sendRole("m", "OWNER")).status).toBe(403);
    expect(db.membership.update).not.toHaveBeenCalled();
  });

  it("goes by the roles as they are once it is this change's turn", async () => {
    requireAccess.mockResolvedValue({ membership: { id: "m", role: "OWNER" } });
    db.membership.findUnique.mockResolvedValue({ id: "n", role: "OWNER", chapterId: "c", chapter: { slug: "abc" }, user: { name: "Mia" } });
    db.membership.findFirst.mockResolvedValue({ role: "MEMBER" });
    db.membership.findFirstOrThrow.mockResolvedValue({ role: "OWNER" });
    db.membership.count.mockResolvedValue(0);
    expect((await sendRole("n", "MEMBER")).status).toBe(403);
    expect(db.membership.update).not.toHaveBeenCalled();
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      db.membership.findFirst.mock.invocationCallOrder[0],
    );
  });

  it("logs the role the member had when this change ran", async () => {
    requireAccess.mockResolvedValue({ membership: { id: "m", role: "OWNER" } });
    db.membership.findUnique.mockResolvedValue({ id: "n", role: "MEMBER", chapterId: "c", chapter: { slug: "abc" }, user: { name: "Mia" } });
    db.membership.findFirst.mockResolvedValue({ role: "OWNER" });
    db.membership.findFirstOrThrow.mockResolvedValue({ role: "ADMIN" });
    db.membership.count.mockResolvedValue(1);
    db.membership.update.mockResolvedValue({ role: "OWNER" });
    expect((await sendRole("n", "OWNER")).status).toBe(200);
    expect(db.changeRecord.create.mock.calls[0][0].data).toMatchObject({
      action: "role.changed",
      changes: [{ field: "Role", from: "Admin", to: "Owner" }],
    });
    expect(vi.mocked(logAuditEntry).mock.calls[0][0].metadata).toMatchObject({ from: "ADMIN", to: "OWNER" });
  });

  it("won't make someone an admin before they can sign in", async () => {
    requireAccess.mockResolvedValue({ membership: { id: "m", role: "OWNER" } });
    db.membership.findUnique.mockResolvedValue({
      id: "n", role: "MEMBER", chapterId: "c", chapter: { slug: "abc" }, user: { name: "Mia", rosterChapterId: "c" },
    });
    expect((await sendRole("n", "ADMIN")).status).toBe(403);
    expect(db.membership.update).not.toHaveBeenCalled();
  });

  it("won't deactivate an owner, but can bring one back", async () => {
    requireAccess.mockResolvedValue({ user: { id: "me" }, membership: { id: "m", role: "ADMIN" } });
    db.membership.findFirst.mockResolvedValue({ id: "o", role: "OWNER", chapterId: "c", user: {}, chapter: {} });
    db.membership.update.mockResolvedValue({ id: "o", role: "OWNER" });
    const send = (action: string) => {
      const body = new FormData();
      body.set("memberId", "o");
      body.set("chapterSlug", "abc");
      body.set("action", action);
      return deactivate(new NextRequest("http://localhost/x", { method: "POST", body }));
    };
    expect((await send("deactivate")).status).toBe(403);
    expect(db.membership.update).not.toHaveBeenCalled();
    expect((await send("reactivate")).status).toBe(200);
  });

  it("keeps owners and yourself out of bulk changes", async () => {
    const send = (action: string, data?: object) =>
      bulk(new Request("http://localhost/x", {
        method: "POST",
        body: JSON.stringify({ chapterSlug: "abc", action, memberIds: ["m1"], data }),
      }));
    requireAccess.mockResolvedValue({ user: { id: "me" }, membership: { id: "m", chapterId: "c", role: "OWNER" } });
    db.membership.count.mockResolvedValue(1);
    expect((await send("deactivate")).status).toBe(403);
    expect((await send("updateRole", { role: "OWNER" })).status).toBe(400);
    expect(db.membership.updateMany).not.toHaveBeenCalled();
    db.membership.count.mockResolvedValue(0);
    db.membership.updateMany.mockResolvedValue({ count: 1 });
    db.membership.findMany.mockResolvedValue([
      { id: "m1", role: "MEMBER", user: { name: "Jordan Lee" } },
      { id: "m2", role: "ADMIN", user: { name: "Sam Hall" } },
    ]);
    expect((await send("deactivate")).status).toBe(200);
    // Only people whose role really changed are named
    expect((await send("updateRole", { role: "ADMIN" })).status).toBe(200);
    expect(db.changeRecord.create.mock.lastCall?.[0].data).toMatchObject({
      summary: "Changed the role of 1 member",
      changes: [{ field: "Jordan Lee", from: "Member", to: "Admin" }],
    });
  });
});
