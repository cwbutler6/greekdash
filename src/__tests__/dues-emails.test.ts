import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db, sendEmail, getServerSession, setDuesStatus } = vi.hoisted(() => ({
  db: {
    duesPayment: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), fields: { paidAt: "paidAt-column" } },
    duesReminder: { count: vi.fn(), createManyAndReturn: vi.fn(), deleteMany: vi.fn() },
    user: { findUnique: vi.fn() },
    chapter: { findUnique: vi.fn(), update: vi.fn() },
    membership: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
  },
  sendEmail: vi.fn(),
  getServerSession: vi.fn(),
  setDuesStatus: vi.fn(),
}));
vi.mock("next-auth/next", () => ({ getServerSession }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({ prisma: db, db }));
vi.mock("@/lib/stripe", () => ({ default: {} }));
vi.mock("@/lib/mail", () => ({ sendEmail }));
vi.mock("@/lib/services/finance-service", () => ({
  DUES_OWED: { status: { in: ["PENDING", "OVERDUE"] } },
  financeService: { setDuesStatus },
}));

import { reminderStage, sendDueReminders, sendDuesReceipt } from "@/lib/dues-emails";
import { GET } from "@/app/api/cron/dues-reminders/route";
import { PATCH as saveSettings } from "@/app/api/chapters/[chapterSlug]/finance/dues/email-settings/route";
import { PATCH as setStatus } from "@/app/api/chapters/[chapterSlug]/finance/dues/payments/[paymentId]/status/route";

const now = new Date("2027-01-15T15:00:00Z");
const due = (daysLate: number) => new Date(Date.UTC(2027, 0, 15 - daysLate, 12));

/** One unpaid due, a week away, for an active member of chapter c */
const owed = (over: object = {}) => ({
  id: "d1", chapterId: "c", userId: "u1", amount: 150, dueDate: due(-7), reminders: [],
  chapter: { name: "Test Chapter" },
  duesPlan: { name: "Chapter dues" },
  user: { name: "Ann", email: "ann@example.com", memberships: [{ chapterId: "c" }] },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  sendEmail.mockResolvedValue({ success: true });
  db.duesReminder.count.mockResolvedValue(0);
  db.duesReminder.createManyAndReturn.mockImplementation(async ({ data }) =>
    data.map((row: { duesPaymentId: string }) => ({ ...row, id: `r-${row.duesPaymentId}` })));
  db.duesPayment.updateMany.mockResolvedValue({ count: 1 });
});
afterEach(() => vi.unstubAllEnvs());

describe("which reminder is due", () => {
  it.each([
    [-8, null], [-7, "WEEK_BEFORE"], [-1, "WEEK_BEFORE"],
    [0, "DUE_DAY"], [6, "DUE_DAY"], [7, "WEEK_LATE"], [13, "WEEK_LATE"],
    [14, null], [29, null], [30, "MONTH_LATE"], [36, "MONTH_LATE"], [37, null], [400, null],
  ])("%i days late: %s", (daysLate, stage) => {
    expect(reminderStage(due(daysLate), now)?.stage ?? null).toBe(stage);
  });

  it("reads older due dates saved as midnight as the same day", () => {
    expect(reminderStage(new Date("2027-01-15T00:00:00Z"), now)?.stage).toBe("DUE_DAY");
  });
});

describe("daily reminders", () => {
  it("only looks at unpaid dues in chapters that turned reminders on", async () => {
    db.duesPayment.findMany.mockResolvedValue([]);
    await sendDueReminders(now);
    expect(db.duesPayment.findMany.mock.calls[0][0].where).toMatchObject({
      status: { in: ["PENDING", "OVERDUE"] },
      chapter: { duesRemindersEnabled: true },
    });
  });

  it("puts everything one member owes a chapter in one email", async () => {
    db.duesPayment.findMany.mockResolvedValue([
      owed(),
      owed({ id: "d2", amount: 75, dueDate: due(0), duesPlan: { name: "National dues" } }),
    ]);
    expect(await sendDueReminders(now)).toEqual({ sent: 1, failed: 0, waiting: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith("ann@example.com", "duesReminder", {
      memberName: "Ann",
      chapterName: "Test Chapter",
      dues: [
        { planName: "Chapter dues", formattedAmount: "$150.00", dueDate: "January 22, 2027" },
        { planName: "National dues", formattedAmount: "$75.00", dueDate: "January 15, 2027 (today)" },
      ],
    });
  });

  it("skips people who left the chapter, have no email, or already got this reminder", async () => {
    db.duesPayment.findMany.mockResolvedValue([
      owed({ user: { name: "Left", email: "left@example.com", memberships: [{ chapterId: "other" }] } }),
      owed({ id: "d2", userId: "u2", user: { name: "None", email: null, memberships: [{ chapterId: "c" }] } }),
      owed({ id: "d3", userId: "u3", reminders: [{ stage: "WEEK_BEFORE", dueDate: due(-7) }] }),
    ]);
    await sendDueReminders(now);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("reminds again when an officer moved the due date", async () => {
    db.duesPayment.findMany.mockResolvedValue([
      owed({ reminders: [{ stage: "WEEK_BEFORE", dueDate: due(20) }] }),
    ]);
    expect((await sendDueReminders(now)).sent).toBe(1);
  });

  it("uses the address an officer typed for a member without an account", async () => {
    db.duesPayment.findMany.mockResolvedValue([
      owed({ user: { name: "Bo", email: null, contactEmail: "bo@example.com", memberships: [{ chapterId: "c" }] } }),
    ]);
    await sendDueReminders(now);
    expect(sendEmail.mock.calls[0][0]).toBe("bo@example.com");
  });

  it("sends nothing when another run already claimed the reminder", async () => {
    db.duesPayment.findMany.mockResolvedValue([owed()]);
    db.duesReminder.createManyAndReturn.mockResolvedValue([]);
    await sendDueReminders(now);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("tries again the next day when an email doesn't go out", async () => {
    db.duesPayment.findMany.mockResolvedValue([owed()]);
    sendEmail.mockResolvedValue({ success: false });
    expect(await sendDueReminders(now)).toEqual({ sent: 0, failed: 1, waiting: 0 });
    expect(db.duesReminder.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r-d1"] } } });
  });

  it("stops at the daily limit and sends the ones that waited longest first", async () => {
    vi.stubEnv("DUES_REMINDERS_PER_DAY", "1");
    db.duesPayment.findMany.mockResolvedValue([
      owed(),
      owed({ id: "d2", userId: "u2", dueDate: due(-3), user: { name: "Bo", email: "bo@example.com", memberships: [{ chapterId: "c" }] } }),
    ]);
    expect(await sendDueReminders(now)).toEqual({ sent: 1, failed: 0, waiting: 1 });
    expect(sendEmail.mock.calls[0][0]).toBe("bo@example.com");
  });
});

it("counts reminders from an earlier run the same day toward the limit", async () => {
  vi.stubEnv("DUES_REMINDERS_PER_DAY", "2");
  db.duesReminder.count.mockResolvedValue(3);
  db.duesPayment.findMany.mockResolvedValue([owed()]);
  expect(await sendDueReminders(now)).toEqual({ sent: 0, failed: 0, waiting: 1 });
  expect(db.duesReminder.count).toHaveBeenCalledWith({ where: { createdAt: { gte: new Date("2027-01-15T00:00:00Z") } } });
});

describe("the daily job's address", () => {
  const call = (auth?: string) =>
    GET(new NextRequest("http://localhost/api/cron/dues-reminders", { headers: auth ? { authorization: auth } : {} }));

  it("refuses callers without the secret, also when no secret is set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await call()).status).toBe(401);
    expect(db.duesPayment.findMany).not.toHaveBeenCalled();
  });

  it("runs for the scheduler", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    db.duesPayment.findMany.mockResolvedValue([]);
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 0, failed: 0, waiting: 0 });
  });
});

const paid = (over: object = {}) => ({
  id: "d1", amount: 150, status: "PAID", paidAt: new Date("2027-01-15T03:00:00Z"), receiptSentAt: null,
  chapter: { name: "Test Chapter", duesReceiptsEnabled: true },
  duesPlan: { name: "Chapter dues" },
  user: { name: "Ann", email: "ann@example.com" },
  ...over,
});

describe("receipts", () => {
  it("emails the member what was paid and the day it was paid in the US", async () => {
    db.duesPayment.findUnique.mockResolvedValue(paid());
    expect(await sendDuesReceipt("d1")).toBe("sent");
    expect(sendEmail).toHaveBeenCalledWith("ann@example.com", "duesReceipt", {
      memberName: "Ann", chapterName: "Test Chapter", planName: "Chapter dues",
      formattedAmount: "$150.00", paidDate: "January 14, 2027", reference: "d1",
    });
  });

  it("sends nothing when the chapter has receipts off", async () => {
    db.duesPayment.findUnique.mockResolvedValue(paid({ chapter: { name: "T", duesReceiptsEnabled: false } }));
    expect(await sendDuesReceipt("d1")).toBe("off");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sends nothing for dues that aren't paid", async () => {
    db.duesPayment.findUnique.mockResolvedValue(paid({ status: "WAIVED", paidAt: null }));
    expect(await sendDuesReceipt("d1")).toBe("not_paid");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("says so when the member has no email", async () => {
    db.duesPayment.findUnique.mockResolvedValue(paid({ user: { name: "Ann", email: null } }));
    expect(await sendDuesReceipt("d1")).toBe("no_email");
  });

  it("doesn't send a second receipt for the same payment", async () => {
    db.duesPayment.findUnique.mockResolvedValue(paid());
    db.duesPayment.updateMany.mockResolvedValue({ count: 0 });
    expect(await sendDuesReceipt("d1")).toBe("already_sent");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("can be sent later when the email fails, and never throws", async () => {
    db.duesPayment.findUnique.mockResolvedValue(paid());
    sendEmail.mockResolvedValue({ success: false });
    expect(await sendDuesReceipt("d1")).toBe("failed");
    expect(db.duesPayment.updateMany).toHaveBeenLastCalledWith({ where: { id: "d1" }, data: { receiptSentAt: null } });
    db.duesPayment.findUnique.mockRejectedValue(new Error("db down"));
    expect(await sendDuesReceipt("d1")).toBe("failed");
  });
});

describe("officer actions", () => {
  const patch = (handler: typeof saveSettings, body: object) =>
    handler(new NextRequest("http://localhost/x", { method: "PATCH", body: JSON.stringify(body) }), {
      params: Promise.resolve({ chapterSlug: "abc", paymentId: "d1" }),
    } as never);

  it("sends a receipt when dues are marked paid, and says how it went", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u", email: "u@example.com" } });
    db.user.findUnique.mockResolvedValue({ memberships: [{}] });
    db.chapter.findUnique.mockResolvedValue({ id: "c" });
    setDuesStatus.mockResolvedValue({ id: "d1" });
    db.duesPayment.findUnique.mockResolvedValue(paid());
    expect(await (await patch(setStatus as never, { status: "PAID" })).json()).toEqual({ id: "d1", receipt: "sent" });
    sendEmail.mockClear();
    expect(await (await patch(setStatus as never, { status: "WAIVED" })).json()).toEqual({ id: "d1" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("lets only the chapter's admins switch the emails on", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u" } });
    db.membership.findFirst.mockResolvedValue(null);
    expect((await patch(saveSettings, { duesRemindersEnabled: true })).status).toBe(403);
    expect(db.chapter.update).not.toHaveBeenCalled();

    db.membership.findFirst.mockResolvedValue({ chapterId: "c" });
    db.chapter.update.mockResolvedValue({ duesRemindersEnabled: true, duesReceiptsEnabled: false });
    expect((await patch(saveSettings, { duesRemindersEnabled: true, name: "Hacked" })).status).toBe(200);
    expect(db.chapter.update.mock.calls[0][0]).toMatchObject({ where: { id: "c" }, data: { duesRemindersEnabled: true } });
    expect(db.chapter.update.mock.calls[0][0].data).not.toHaveProperty("name");
    expect((await patch(saveSettings, { duesRemindersEnabled: "yes" })).status).toBe(400);
  });
});
