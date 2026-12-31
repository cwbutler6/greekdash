import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, calls } = vi.hoisted(() => {
  process.env.ONLINE_DUES_ENABLED = "true";
  process.env.NEXTAUTH_URL = "https://www.example.com";
  return {
    db: {
      eventOrder: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
      eventTicket: { updateMany: vi.fn() },
      transaction: { create: vi.fn(), deleteMany: vi.fn() },
      changeRecord: { create: vi.fn() },
      user: { findUnique: vi.fn() },
      $queryRaw: vi.fn(),
      $transaction: vi.fn(),
    },
    calls: { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn(), account: vi.fn() },
  };
});
vi.mock("@/lib/db", () => ({ prisma: db, db }));
vi.mock("@/lib/stripe", () => ({
  default: {
    checkout: { sessions: { create: calls.create, retrieve: calls.retrieve, expire: calls.expire } },
    v2: { core: { accounts: { retrieve: calls.account } } },
  },
}));

import { canPayOrderOnline, openTicketCheckout, recordTicketPayment, recordTicketRefund, settleOrder } from "@/lib/events/ticket-checkout";

const chapter = { id: "c", name: "Test Chapter", slug: "abc", stripeConnectAccountId: "acct_1", stripeConnectReady: true };
const kind = (id: string, name: string) => ({ ticketType: { id, name }, checkedInAt: null });
const base = {
  id: "o", token: "tok", eventId: "e", chapterId: "c", chapter, buyerName: "Jordan Lee", buyerEmail: "j@example.com",
  totalCents: 8000, paymentStatus: "UNPAID", paymentMethod: null as string | null, canceledAt: null as Date | null,
  stripeCheckoutSessionId: null as string | null, stripePaymentIntentId: null as string | null, paymentNote: null as string | null,
  updatedAt: new Date(1000), event: { title: "Spring Gala", status: "UPCOMING" },
  tickets: [
    { ...kind("g", "Guest"), priceCents: 4000 },
    { ...kind("g", "Guest"), priceCents: 4000 },
    { ...kind("v", "Volunteer"), priceCents: 0 },
  ],
};
let order = { ...base };
const session = (fields: object = {}) =>
  ({ id: "cs_1", status: "complete", payment_status: "paid", amount_total: 8000, currency: "usd", payment_intent: "pi_1", metadata: { ticketOrderId: "o" }, ...fields }) as never;
const charge = (fields: object = {}) =>
  ({ payment_intent: "pi_1", amount_refunded: 8000, refunded: true, metadata: { ticketOrderId: "o" }, ...fields }) as never;
const where = { id: "o", eventId: "e" };
const officer = { userId: "u" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  order = { ...base };
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  db.eventOrder.findUnique.mockImplementation(async () => ({ ...order }));
  db.eventOrder.findFirst.mockImplementation(async ({ where }) => (!where.chapterId || where.chapterId === "c" ? { ...order } : null));
  db.eventOrder.update.mockImplementation(async ({ data }) => (order = { ...order, ...data }));
  db.eventOrder.updateMany.mockImplementation(async ({ data }) => { order = { ...order, ...data }; return { count: 1 }; });
  db.eventTicket.updateMany.mockResolvedValue({ count: base.tickets.length });
  calls.create.mockResolvedValue({ id: "cs_new", url: "https://checkout.stripe.com/new" });
  calls.expire.mockResolvedValue({ id: "cs_1", status: "expired" });
  calls.account.mockResolvedValue({ configuration: { merchant: { capabilities: { card_payments: { status: "active" } } } } });
});

describe("opening the payment page", () => {
  it("charges the price each ticket was ordered at, on the chapter's own account", async () => {
    expect(await openTicketCheckout("tok")).toBe("https://checkout.stripe.com/new");
    const [page, options] = calls.create.mock.calls[0];
    expect(page.line_items).toHaveLength(1);
    expect(page.line_items[0]).toMatchObject({ quantity: 2, price_data: { unit_amount: 4000 } });
    expect(page.metadata).toEqual({ ticketOrderId: "o" });
    expect(options.stripeAccount).toBe("acct_1");
    expect(order.stripeCheckoutSessionId).toBe("cs_new");
  });

  it("goes back to a page that is still open", async () => {
    order.stripeCheckoutSessionId = "cs_1";
    calls.retrieve.mockResolvedValue({ id: "cs_1", status: "open", url: "https://checkout.stripe.com/old" });
    expect(await openTicketCheckout("tok")).toBe("https://checkout.stripe.com/old");
    expect(calls.create).not.toHaveBeenCalled();
  });

  it("closes the new page when the order was settled in the meantime", async () => {
    db.eventOrder.updateMany.mockResolvedValue({ count: 0 });
    await expect(openTicketCheckout("tok")).rejects.toThrow("just changed");
    expect(calls.expire).toHaveBeenCalledWith("cs_new", {}, { stripeAccount: "acct_1" });
  });

  it("never asks twice for money that is in or on its way", async () => {
    order.stripeCheckoutSessionId = "cs_1";
    calls.retrieve.mockResolvedValue(session());
    await expect(openTicketCheckout("tok")).rejects.toThrow("just paid online");
    order = { ...base, stripeCheckoutSessionId: "cs_1" };
    calls.retrieve.mockResolvedValue(session({ amount_total: 1 }));
    await expect(openTicketCheckout("tok")).rejects.toThrow("already came in");
    order = { ...base, stripeCheckoutSessionId: "cs_1" };
    calls.retrieve.mockResolvedValue(session({ payment_status: "unpaid", payment_intent: { id: "pi_1", status: "processing" } }));
    await expect(openTicketCheckout("tok")).rejects.toThrow("on its way");
    expect(calls.create).not.toHaveBeenCalled();
  });

  it("is offered only when there is something to pay and the chapter can take it", () => {
    expect(canPayOrderOnline(order)).toBe(true);
    for (const change of [
      { paymentStatus: "PAID" }, { canceledAt: new Date() }, { totalCents: 49 }, { event: { status: "CANCELED" } },
      { chapter: { stripeConnectAccountId: null, stripeConnectReady: false } }, { chapter: { ...chapter, stripeConnectReady: false } },
    ]) expect(canPayOrderOnline({ ...order, ...change })).toBe(false);
  });
});

describe("money arriving", () => {
  it("marks the order paid and adds one ledger row, however often Stripe says so", async () => {
    expect(await recordTicketPayment(session(), "c")).toBe("paid");
    expect(await recordTicketPayment(session(), "c")).toBe("already recorded");
    expect(order).toMatchObject({ paymentStatus: "PAID", paymentMethod: "Online", stripePaymentIntentId: "pi_1" });
    expect(db.transaction.create).toHaveBeenCalledTimes(1);
    expect(db.transaction.create.mock.calls[0][0].data.amount).toBe(80);
  });

  it("ignores other sales, unpaid pages and other chapters' orders", async () => {
    expect(await recordTicketPayment(session({ metadata: {} }), "c")).toBeNull();
    expect(await recordTicketPayment(session({ payment_status: "unpaid" }), "c")).toBeNull();
    expect(await recordTicketPayment(session(), "someone-else")).toBe("not found");
    expect(db.eventOrder.update).not.toHaveBeenCalled();
  });

  it("leaves a note instead of guessing when the money doesn't fit", async () => {
    expect(await recordTicketPayment(session({ amount_total: 100 }), "c")).toBe("needs a look");
    expect(order).toMatchObject({ paymentStatus: "UNPAID" });
    order = { ...base, paymentStatus: "PAID", paymentMethod: "Cash" };
    expect(await recordTicketPayment(session(), "c")).toBe("needs a look");
    expect(order.paymentNote).toContain("$80.00 also came in online");
    await recordTicketRefund(charge(), "c");
    expect(order).toMatchObject({ paymentStatus: "PAID", paymentMethod: "Cash" });
    expect(order.paymentNote).toContain("was refunded");
    expect(await recordTicketPayment(session(), "c")).toBe("already recorded");
    expect(db.transaction.create).not.toHaveBeenCalled();
  });

  it("shows money for canceled tickets as paid, so it can be given back", async () => {
    order.canceledAt = new Date();
    await recordTicketPayment(session(), "c");
    expect(order.paymentStatus).toBe("PAID");
    expect(order.paymentNote).toContain("after the tickets were canceled");
  });
});

describe("money going back", () => {
  it("marks a full refund and only notes a partial one", async () => {
    order = { ...base, paymentStatus: "PAID", paymentMethod: "Online", stripePaymentIntentId: "pi_1" };
    await recordTicketRefund(charge({ amount_refunded: 1000, refunded: false }), "c");
    expect(order).toMatchObject({ paymentStatus: "PAID", paymentNote: "$10.00 was refunded online." });
    await recordTicketRefund(charge(), "c");
    expect(order).toMatchObject({ paymentStatus: "REFUNDED", canceledAt: null });
    expect(db.transaction.deleteMany).toHaveBeenCalledTimes(1);
  });

  it("keeps the note about a second payment when the first is refunded", async () => {
    order = { ...base, paymentStatus: "PAID", paymentMethod: "Online", stripePaymentIntentId: "pi_1" };
    await recordTicketPayment(session({ payment_intent: "pi_2" }), "c");
    await recordTicketRefund(charge({ amount_refunded: 1000, refunded: false }), "c");
    await recordTicketRefund(charge(), "c");
    expect(order.paymentStatus).toBe("REFUNDED");
    expect(order.paymentNote).toMatch(/^[^\n]*\(pi_2\)\.$/);
  });

  it("makes Stripe repeat a refund that arrives before its payment", async () => {
    await expect(recordTicketRefund(charge(), "c")).rejects.toThrow("before its payment");
  });
});

describe("an officer settling an order", () => {
  it("closes the buyer's open payment page first", async () => {
    order.stripeCheckoutSessionId = "cs_1";
    calls.retrieve.mockResolvedValue({ id: "cs_1", status: "open" });
    await settleOrder(where, { action: "paid", method: "Cash" }, officer);
    expect(calls.expire).toHaveBeenCalled();
    expect(order.paymentMethod).toBe("Cash");
  });

  it("stops when the buyer paid a moment earlier", async () => {
    order.stripeCheckoutSessionId = "cs_1";
    calls.retrieve.mockResolvedValueOnce({ id: "cs_1", status: "open" }).mockResolvedValue(session());
    calls.expire.mockRejectedValue(new Error("not open"));
    await expect(settleOrder(where, { action: "cancel", refunded: false }, officer)).rejects.toThrow("just paid online");
    expect(order).toMatchObject({ paymentStatus: "PAID", canceledAt: null });
  });

  it("stops when a payment page was opened in between", async () => {
    db.$queryRaw.mockImplementation(async () => { order.stripeCheckoutSessionId = "cs_new"; });
    await expect(settleOrder(where, { action: "paid", method: "Cash" }, officer)).rejects.toThrow("just opened the payment page");
  });

  it("can't call an online payment unpaid", async () => {
    order = { ...base, paymentStatus: "PAID", paymentMethod: "Online" };
    await expect(settleOrder(where, { action: "unpaid" }, officer)).rejects.toThrow("Stripe dashboard");
  });
});
