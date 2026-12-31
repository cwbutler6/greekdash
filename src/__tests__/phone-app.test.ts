import { readFileSync } from "fs";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getToken, sendNotification, WebPushError, db } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getToken: vi.fn(),
  sendNotification: vi.fn(),
  WebPushError: class extends Error {
    constructor(public statusCode: number) {
      super("push failed");
    }
  },
  db: {
    pushDevice: { findMany: vi.fn(), deleteMany: vi.fn(), upsert: vi.fn() },
  },
}));
vi.mock("next-auth", () => ({ getServerSession, default: vi.fn() }));
vi.mock("next-auth/jwt", () => ({ getToken }));
vi.mock("next-auth/middleware", () => ({ withAuth: (fn: unknown) => fn }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("web-push", () => ({ sendNotification, WebPushError }));

import middleware, { config } from "@/middleware";
import { DELETE, POST } from "@/app/api/push/route";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { isPushAddress, notifyPhones, pushPublicKey } from "@/lib/push";

const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
const ask = (method: string, body: unknown) =>
  new Request("http://localhost/api/push", { method, body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VAPID_PUBLIC_KEY", "public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private");
  getServerSession.mockResolvedValue({ user: { id: "me" } });
});

describe("where notifications may be sent", () => {
  it("accepts the real notification services", () => {
    expect(isPushAddress(endpoint)).toBe(true);
    expect(isPushAddress("https://web.push.apple.com/QABC")).toBe(true);
    expect(isPushAddress("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushAddress("https://wns2-by3p.notify.windows.com/w/?token=x")).toBe(true);
  });

  it("refuses anything else", () => {
    for (const address of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://fcm.googleapis.com.example.com/x",
      "https://example.com/push.apple.com",
      "https://notpush.apple.com/x",
      "https://user@fcm.googleapis.com/x",
      "https://169.254.169.254/latest",
      "nonsense",
    ]) {
      expect(isPushAddress(address), address).toBe(false);
    }
  });
});

describe("turning notifications on and off", () => {
  it("gives the phone to the person signed in now", async () => {
    expect((await POST(ask("POST", { endpoint, expirationTime: null, keys }))).status).toBe(200);
    const saved = db.pushDevice.upsert.mock.calls[0][0];
    expect(saved.where).toEqual({ endpoint });
    expect(saved.update).toEqual({ userId: "me", ...keys });
  });

  it("refuses other addresses, bad keys and signed-out requests", async () => {
    expect((await POST(ask("POST", { endpoint: "https://example.com/x", keys }))).status).toBe(400);
    expect((await POST(ask("POST", { endpoint, keys: { ...keys, auth: "x" } }))).status).toBe(400);
    getServerSession.mockResolvedValue(null);
    expect((await POST(ask("POST", { endpoint, keys }))).status).toBe(401);
    expect((await DELETE(ask("DELETE", { endpoint }))).status).toBe(401);
    expect(db.pushDevice.upsert).not.toHaveBeenCalled();
  });

  it("only removes the person's own phone", async () => {
    await DELETE(ask("DELETE", { endpoint }));
    expect(db.pushDevice.deleteMany).toHaveBeenCalledWith({ where: { endpoint, userId: "me" } });
  });
});

describe("sending", () => {
  const notice = { title: "Abc", body: "New event: Picnic", path: "/abc/portal/events" };

  it("asks for active members of this chapter only", async () => {
    db.pushDevice.findMany.mockResolvedValue([]);
    await notifyPhones("c", ACTIVE_MEMBER, notice, "sender");
    expect(db.pushDevice.findMany.mock.calls[0][0].where).toEqual({
      user: {
        memberships: {
          some: { chapterId: "c", isActive: true, role: { in: ["MEMBER", "ADMIN", "OWNER"] } },
        },
      },
      userId: { not: "sender" },
    });
  });

  it("forgets phones that are gone, and keeps ones that failed for now", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.pushDevice.findMany.mockResolvedValue(
      ["ok", "gone", "busy"].map((id) => ({ id, endpoint: `${endpoint}/${id}`, ...keys }))
    );
    sendNotification.mockImplementation(async (device: { endpoint: string }) => {
      if (device.endpoint.endsWith("gone")) throw new WebPushError(410);
      if (device.endpoint.endsWith("busy")) throw new WebPushError(503);
    });
    await notifyPhones("c", ACTIVE_MEMBER, notice);
    expect(sendNotification).toHaveBeenCalledTimes(3);
    expect(db.pushDevice.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["gone"] } } });
  });

  it("never throws, and does nothing without keys", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.pushDevice.findMany.mockRejectedValue(new Error("database is down"));
    await expect(notifyPhones("c", ACTIVE_MEMBER, notice)).resolves.toBeUndefined();

    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    db.pushDevice.findMany.mockClear();
    expect(pushPublicKey()).toBeNull();
    await notifyPhones("c", ACTIVE_MEMBER, notice);
    expect(db.pushDevice.findMany).not.toHaveBeenCalled();
  });
});

describe("the installed app", () => {
  it("can fetch its background file while signed out", () => {
    const pattern = new RegExp(`^${config.matcher[config.matcher.length - 1]}$`);
    expect(pattern.test("/sw.js")).toBe(false);
    expect(pattern.test("/api/push")).toBe(true);
  });

  it("opens on the login page, which sends signed-in members to their chapter", async () => {
    const manifest = JSON.parse(readFileSync("public/icons/site.webmanifest", "utf8"));
    expect(manifest).toMatchObject({ start_url: "/login", scope: "/", display: "standalone" });
    getToken.mockResolvedValue({ memberships: [{ chapterSlug: "abc", role: "MEMBER" }] });
    const run = middleware as unknown as (r: NextRequest) => Promise<Response>;
    const response = await run(new NextRequest("http://localhost/login"));
    expect(response.headers.get("location")).toBe("http://localhost/abc/portal");
  });
});
