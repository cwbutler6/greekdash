import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getToken, db, deleteObject } = vi.hoisted(() => ({
  getToken: vi.fn(),
  deleteObject: vi.fn(),
  db: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    user: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
    file: { findMany: vi.fn() },
    profile: { findMany: vi.fn(), deleteMany: vi.fn() },
    chapter: { deleteMany: vi.fn() },
    pushDevice: { findMany: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn() },
    auditLog: { updateMany: vi.fn() },
    verificationToken: { deleteMany: vi.fn() },
    eventOrder: { updateMany: vi.fn() },
    eventTicket: { updateMany: vi.fn() },
    ...Object.fromEntries(
      ["messageLog", "membership", "eventRSVP", "account", "session", "feedbackRequest", "invite"].map(
        (table) => [table, { deleteMany: vi.fn() }]
      )
    ),
  },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("next-auth/jwt", () => ({ getToken }));
vi.mock("next-auth/middleware", () => ({ withAuth: (fn: unknown) => fn }));
vi.mock("@/lib/storage", () => ({ deleteObject }));

import middleware from "@/middleware";
import { deleteAccount } from "@/lib/delete-account";
import { isPushToken, notifyPhones } from "@/lib/push";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { screenForPath } from "@greekdash/shared/app-links";
import { brandColors } from "@greekdash/shared/brand";
import { currentDuesStatus, totalOwed } from "@greekdash/shared/dues";

beforeEach(() => {
  vi.resetAllMocks();
  db.profile.findMany.mockResolvedValue([]);
  db.$transaction.mockImplementation((work) => work(db));
  db.file.findMany.mockResolvedValue([]);
});

describe("the app's sign-in", () => {
  const visit = (path: string, headers: Record<string, string>) =>
    middleware(new NextRequest(`http://localhost${path}`, { headers }), {} as never) as Promise<Response>;

  it("reaches the API as the session cookie, in place of any cookie sent along", async () => {
    getToken.mockResolvedValue({ memberships: [{ chapterSlug: "a-b", role: "MEMBER" }] });
    const response = await visit("/api/chapters/a-b/events", {
      authorization: "Bearer good.token",
      cookie: "next-auth.session-token=someone-else",
    });
    expect(response.headers.get("x-middleware-next")).toBe("1");
    const cookie = response.headers.get("x-middleware-request-cookie");
    expect(cookie).toContain("next-auth.session-token=good.token");
    expect(cookie).not.toContain("someone-else");
  });

  it("gets the same refusals as the site", async () => {
    getToken.mockResolvedValue({ memberships: [{ chapterSlug: "a-b", role: "PENDING_MEMBER" }] });
    const headers = { authorization: "Bearer good.token" };
    expect((await visit("/api/chapters/a-b/events", headers)).status).toBe(403);
    expect((await visit("/api/chapters/other/events", headers)).status).toBe(403);
  });

  it("answers 401, not the sign-in page, when the token is no good", async () => {
    getToken.mockResolvedValue(null);
    expect((await visit("/api/mobile/me", { authorization: "Bearer old.token" })).status).toBe(401);
  });

  it("does not open pages", async () => {
    getToken.mockResolvedValue(null);
    const response = await visit("/a-b/admin", { authorization: "Bearer good.token" });
    expect(response.headers.get("x-middleware-request-cookie")).toBeNull();
    expect(response.headers.get("location")).toContain("/login");
  });
});

describe("deleting an account", () => {
  const chapterWith = (others: string[], subscription: unknown = null) => {
    db.user.findUniqueOrThrow.mockResolvedValue({
      email: "me@example.com",
      memberships: [
        { chapter: { id: "c1", name: "Alpha", subscription, memberships: others.map((role) => ({ role })) } },
      ],
    });
  };

  it("keeps the chapter when others are in it", async () => {
    chapterWith(["OWNER", "MEMBER"]);
    expect(await deleteAccount("me")).toEqual({});
    expect(db.chapter.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [] } } });
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.user.findUniqueOrThrow.mock.invocationCallOrder[0]);
    expect(db.verificationToken.deleteMany).toHaveBeenCalledWith({ where: { identifier: "me@example.com" } });
    expect(db.user.update.mock.calls[0][0].data).toMatchObject({ email: null, password: null, name: "Deleted member" });
  });

  it("stops when members would be left without an owner", async () => {
    chapterWith(["ADMIN", "MEMBER"]);
    expect((await deleteAccount("me")).problem).toContain("needs an owner");
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("deletes a chapter with nobody else in it, files first", async () => {
    chapterWith([]);
    db.file.findMany.mockResolvedValue([{ path: "c1/a.pdf" }]);
    db.profile.findMany.mockResolvedValue([
      { profileImage: "/api/profile-images/c1/me.jpg" },
      { profileImage: "https://lh3.googleusercontent.com/a/me" },
      { profileImage: null },
    ]);
    await deleteAccount("me");
    expect(deleteObject.mock.calls.map(([key]) => key)).toEqual(["profiles/c1/me.jpg", "c1/a.pdf"]);
    expect(db.chapter.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["c1"] } } });
  });

  it("changes nothing when the files can't be removed, or a plan is still being paid for", async () => {
    chapterWith([]);
    db.file.findMany.mockResolvedValue([{ path: "c1/a.pdf" }]);
    deleteObject.mockRejectedValue(new Error("down"));
    await expect(deleteAccount("me")).rejects.toThrow("down");
    chapterWith([], { stripeSubscriptionId: "sub_1", status: "ACTIVE" });
    expect((await deleteAccount("me")).problem).toContain("paid plan");
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("phone notifications", () => {
  const phone = (n: number, receiptId: string | null = null) => ({ id: `d${n}`, token: `ExponentPushToken[${n}]`, receiptId });
  const answer = (data: unknown) => ({ ok: true, json: async () => ({ data }) });

  it("only takes addresses made by Expo", () => {
    expect(isPushToken("ExponentPushToken[abcdefghij1234567890]")).toBe(true);
    expect(isPushToken("https://example.com")).toBe(false);
    expect(isPushToken(["ExponentPushToken[abcdefghij1234567890]"])).toBe(false);
  });

  it("sends in groups of 100 and forgets phones without the app", async () => {
    db.pushDevice.findMany.mockResolvedValue(Array.from({ length: 101 }, (_, n) => phone(n)));
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
      answer(
        JSON.parse(init.body as string).map((_: unknown, i: number) =>
          i === 0 ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: `r${i}` }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    await notifyPhones("c1", ACTIVE_MEMBER, { title: "Alpha", body: "New event", path: "/alpha/portal/events" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(db.pushDevice.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["d0"] } } });
    expect(db.pushDevice.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["d100"] } } });
  });

  it("skips a phone the last send found gone", async () => {
    db.pushDevice.findMany.mockResolvedValue([phone(1, "r1"), phone(2, "r2")]);
    const fetchMock = vi.fn(async (url: string, _init: RequestInit) =>
      url.endsWith("getReceipts")
        ? answer({ r1: { status: "error", details: { error: "DeviceNotRegistered" } }, r2: { status: "ok" } })
        : answer([{ status: "ok", id: "r3" }])
    );
    vi.stubGlobal("fetch", fetchMock);
    await notifyPhones("c1", ACTIVE_MEMBER, { title: "Alpha", body: "New event" });
    const sent = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(sent.map(({ to }: { to: string }) => to)).toEqual(["ExponentPushToken[2]"]);
  });

  it("opens the matching screen", () => {
    expect(screenForPath("/a-b/portal/events")).toEqual({ slug: "a-b", screen: "/events" });
    expect(screenForPath("/a-b/admin/pending")).toEqual({ slug: "a-b", screen: "/requests" });
    expect(screenForPath("/a-b/portal")).toEqual({ slug: "a-b", screen: "/" });
    expect(screenForPath("https://example.com/a/admin")).toBeNull();
    expect(screenForPath(undefined)).toBeNull();
  });
});

describe("what the app and the site share", () => {
  it("has the same colors in both", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const blocks = { light: css.split(":root {")[1].split("}")[0], dark: css.split(".dark {")[1].split("}")[0] };
    for (const mode of ["light", "dark"] as const) {
      for (const [name, value] of Object.entries(brandColors[mode])) {
        const variable = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
        expect(blocks[mode]).toContain(`--${variable}: ${value};`);
      }
    }
  });

  it("adds up what is owed without losing cents", () => {
    const due = (amount: number, status: "PENDING" | "PAID" | "OVERDUE" | "WAIVED") => ({ amount, status });
    expect(totalOwed([due(0.1, "PENDING"), due(0.2, "OVERDUE"), due(50, "PAID"), due(5, "WAIVED")])).toBe(0.3);
  });

  it("calls a late unpaid due overdue, and never a paid one", () => {
    const now = new Date("2027-02-01T12:00:00Z");
    const dueDate = "2027-01-15T12:00:00Z";
    expect(currentDuesStatus({ status: "PENDING", dueDate }, now)).toBe("OVERDUE");
    expect(currentDuesStatus({ status: "PAID", dueDate }, now)).toBe("PAID");
  });
});
