import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import Stripe from "stripe";

const { getServerSession, getToken, db, service, stripeCalls, sendDuesReceipt } = vi.hoisted(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_x";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_platform";
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET = "whsec_connect";
  process.env.ONLINE_DUES_ENABLED = "true";
  process.env.NEXTAUTH_URL = "https://www.example.com";
  return {
    getServerSession: vi.fn(),
    getToken: vi.fn(),
    sendDuesReceipt: vi.fn(),
    db: {
      chapter: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
      membership: { findFirst: vi.fn() },
      user: { findUnique: vi.fn() },
      duesPayment: { findFirst: vi.fn(), updateMany: vi.fn() },
      webhookEvent: { create: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
      subscription: { findFirst: vi.fn(), create: vi.fn() },
      changeRecord: { create: vi.fn() },
      $transaction: vi.fn(),
    },
    service: { setDuesStatus: vi.fn(), changeDuesStatus: vi.fn(), deleteDuesPayment: vi.fn(), updateDuesPayment: vi.fn() },
    stripeCalls: {
      createSession: vi.fn(),
      retrieveSession: vi.fn(),
      expireSession: vi.fn(),
      createAccount: vi.fn(),
      retrieveAccount: vi.fn(),
      createLink: vi.fn(),
    },
  };
});
vi.mock("next-auth", () => ({ getServerSession, default: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession }));
vi.mock("next-auth/jwt", () => ({ getToken }));
vi.mock("next-auth/middleware", () => ({ withAuth: (fn: unknown) => fn }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/auth-options", () => ({ authOptions: {} }));
vi.mock("@/lib/db", () => ({ prisma: db, db }));
vi.mock("@/lib/services/finance-service", () => ({ financeService: service }));
vi.mock("@/lib/dues-emails", () => ({ sendDuesReceipt }));
// Signatures are checked by the real library; only calls to Stripe are faked
vi.mock("@/lib/stripe", async () => {
  const { default: RealStripe } = await vi.importActual<typeof import("stripe")>("stripe");
  return {
    default: {
      webhooks: new RealStripe("sk_test_x").webhooks,
      checkout: {
        sessions: {
          create: stripeCalls.createSession,
          retrieve: stripeCalls.retrieveSession,
          expire: stripeCalls.expireSession,
        },
      },
      v2: {
        core: {
          accounts: { create: stripeCalls.createAccount, retrieve: stripeCalls.retrieveAccount },
          accountLinks: { create: stripeCalls.createLink },
        },
      },
    },
  };
});

import middleware, { config } from "@/middleware";
import { POST as connectWebhook } from "@/app/api/webhooks/stripe/connect/route";
import { POST as platformWebhook } from "@/app/api/webhooks/stripe/route";
import { POST as startCheckout } from "@/app/api/chapters/[chapterSlug]/finance/dues/payments/[paymentId]/checkout/route";
import { PATCH as setStatus } from "@/app/api/chapters/[chapterSlug]/finance/dues/payments/[paymentId]/status/route";
import { DELETE as deleteDues, PATCH as editDues } from "@/app/api/chapters/[chapterSlug]/finance/dues/[id]/route";
import { GET as resumeSetup, POST as connect } from "@/app/api/chapters/[chapterSlug]/finance/stripe-connect/route";

const signer = new Stripe("sk_test_x").webhooks;
const chapter = {
  id: "c1", name: "Test Chapter", slug: "abc",
  stripeConnectAccountId: "acct_1", stripeConnectReady: true, stripeCustomerId: null,
};
const dues = {
  id: "d1", chapterId: "c1", userId: "u1", amount: 285.5, status: "PENDING", notes: null as string | null,
  dueDate: new Date("2027-01-15T00:00:00Z"), updatedAt: new Date("2026-12-31T00:00:00Z"), stripePaymentIntentId: null as string | null,
  stripeCheckoutSessionId: null as string | null,
  user: { email: "m@example.com" }, duesPlan: { name: "Spring dues" }, chapter,
};
const paidSession = {
  id: "cs_1", object: "checkout.session", status: "complete", payment_status: "paid",
  amount_total: 28550, currency: "usd", payment_intent: "pi_1", metadata: { duesPaymentId: "d1" },
};
const activeAccount = {
  id: "acct_1",
  configuration: { merchant: { capabilities: { card_payments: { status: "active" } } } },
};

const event = (type: string, object: object, extra: object = {}) => ({
  id: "evt_1", object: "event", type, created: 1, livemode: false, account: "acct_1", data: { object }, ...extra,
});
const send = (handler: (req: NextRequest) => Promise<Response>, body: object, secret: string) => {
  const payload = JSON.stringify(body);
  return handler(new NextRequest("https://www.example.com/api/webhooks/stripe", {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": signer.generateTestHeaderString({ payload, secret }) },
  }));
};
const params = (more: object = {}) => ({ params: Promise.resolve({ chapterSlug: "abc", paymentId: "d1", id: "d1", ...more }) });
const post = (url = "https://www.example.com/x") => new NextRequest(url, { method: "POST" });
const signedInAs = (id: string, role: string) => {
  getServerSession.mockResolvedValue({ user: { id, email: `${id}@example.com` } });
  db.membership.findFirst.mockImplementation(async ({ where }: { where: { role: { in: string[] } | string } }) => {
    const allowed = typeof where.role === "string" ? [where.role] : where.role.in;
    return allowed.includes(role) ? { id: "m", role, chapterId: "c1", userId: id, chapter } : null;
  });
  db.user.findUnique.mockResolvedValue({ memberships: role === "MEMBER" ? [] : [{}] });
};

// What the dues look like once nothing else can change them. Writes land in setDuesStatus.
type Change = { status: string; notes: string; stripePaymentIntentId?: string } | null;
const whileLocked = (read: (id: string, chapterId: string) => Promise<object | null>) =>
  service.changeDuesStatus.mockImplementation(async (id: string, chapterId: string, actor: object, decide: (d: object) => Change) => {
    const locked = await read(id, chapterId);
    const change = locked && decide(locked);
    if (!change) return null;
    const { status, notes, stripePaymentIntentId: paid } = change;
    return service.setDuesStatus(id, chapterId, status, notes, actor, ...(paid ? [paid] : []));
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  db.webhookEvent.create.mockResolvedValue({ id: "w1" });
  db.chapter.findUnique.mockImplementation(async ({ where }: { where: Record<string, string> }) =>
    where.stripeConnectAccountId === "acct_1" || where.slug === "abc" || where.id === "c1" ? chapter : null);
  db.chapter.updateMany.mockResolvedValue({ count: 1 });
  db.duesPayment.updateMany.mockResolvedValue({ count: 1 });
  db.duesPayment.findFirst.mockImplementation(async ({ where }: { where: Record<string, string> }) =>
    where.chapterId === "c1" && (!where.id || where.id === "d1") ? { ...dues } : null);
  service.setDuesStatus.mockResolvedValue({ id: "d1" });
  whileLocked(async (id, chapterId) => db.duesPayment.findFirst({ where: { id, chapterId } }));
  stripeCalls.createSession.mockResolvedValue({ id: "cs_new", url: "https://checkout.stripe.com/c/cs_new" });
  stripeCalls.retrieveAccount.mockResolvedValue(activeAccount);
  stripeCalls.createLink.mockResolvedValue({ url: "https://connect.stripe.com/setup/1" });
});

describe("Stripe's messages reach the site", () => {
  it.each(["/api/webhooks/stripe", "/api/webhooks/stripe/connect"])("%s is not sent to the login page", async (path) => {
    getToken.mockResolvedValue(null);
    const run = middleware as unknown as (r: NextRequest) => Promise<Response>;
    const res = await run(new NextRequest(`https://www.example.com${path}`, { method: "POST" }));
    expect(res.headers.get("location")).toBeNull();
    expect(config.matcher.length).toBeGreaterThan(0);
  });
});

describe("messages about a chapter's own Stripe account", () => {
  it("refuses a message Stripe did not sign", async () => {
    const res = await send(connectWebhook, event("checkout.session.completed", paidSession), "whsec_wrong");
    expect(res.status).toBe(400);
    expect(service.setDuesStatus).not.toHaveBeenCalled();
  });

  it("takes cards only, whatever else the chapter's Stripe account allows", async () => {
    const { createChapterCheckout } = await import("@/lib/stripe-connect");
    await createChapterCheckout("acct_1", { items: [], successUrl: "s", cancelUrl: "c", metadata: {} }, "key");
    expect(stripeCalls.createSession.mock.lastCall?.[0]).toMatchObject({
      allowed_payment_method_types: ["card"],
      wallet_options: { link: { display: "never" } },
    });
  });

  it("marks dues paid once the money is in", async () => {
    const res = await send(connectWebhook, event("checkout.session.completed", paidSession), "whsec_connect");
    expect(res.status).toBe(200);
    expect(service.setDuesStatus).toHaveBeenCalledWith("d1", "c1", "PAID", "Paid online", { system: "Stripe" }, "pi_1");
    expect(sendDuesReceipt).toHaveBeenCalledWith("d1");
    expect(sendDuesReceipt.mock.invocationCallOrder[0]).toBeGreaterThan(service.setDuesStatus.mock.invocationCallOrder[0]);
  });

  it("waits for a bank payment to clear, then marks it paid", async () => {
    await send(connectWebhook, event("checkout.session.completed", { ...paidSession, payment_status: "unpaid" }), "whsec_connect");
    expect(service.setDuesStatus).not.toHaveBeenCalled();
    await send(connectWebhook, event("checkout.session.async_payment_succeeded", paidSession), "whsec_connect");
    expect(service.setDuesStatus).toHaveBeenCalledTimes(1);
  });

  it("can't mark another chapter's dues paid", async () => {
    db.chapter.findUnique.mockResolvedValue({ ...chapter, id: "c2" });
    const res = await send(connectWebhook, event("checkout.session.completed", paidSession, { account: "acct_2" }), "whsec_connect");
    expect(res.status).toBe(200);
    expect(service.setDuesStatus).not.toHaveBeenCalled();
  });

  it("ignores play money sent to a live site, and the other way round", async () => {
    await send(connectWebhook, event("checkout.session.completed", paidSession, { livemode: true }), "whsec_connect");
    expect(service.setDuesStatus).not.toHaveBeenCalled();
  });

  it.each([{ amount_total: 100 }, { currency: "jpy" }])("doesn't call it paid when the money is wrong: %o", async (wrong) => {
    await send(connectWebhook, event("checkout.session.completed", { ...paidSession, ...wrong }), "whsec_connect");
    expect(service.setDuesStatus).toHaveBeenCalledTimes(1);
    expect(service.setDuesStatus).toHaveBeenCalledWith("d1", "c1", "PENDING", expect.stringMatching(/pi_1/), { system: "Stripe" });
  });

  it("flags a second payment on dues already marked paid by hand", async () => {
    db.duesPayment.findFirst.mockResolvedValue({ ...dues, status: "PAID", notes: "Cash" });
    await send(connectWebhook, event("checkout.session.completed", paidSession), "whsec_connect");
    expect(service.setDuesStatus).toHaveBeenCalledWith("d1", "c1", "PAID", expect.stringMatching(/already.*refund.*pi_1/i), { system: "Stripe" });
  });

  it("does nothing when a payment it has already recorded is sent again, even after a refund", async () => {
    db.duesPayment.findFirst.mockResolvedValue({ ...dues, stripePaymentIntentId: "pi_1" });
    await send(connectWebhook, event("checkout.session.completed", paidSession), "whsec_connect");
    expect(service.setDuesStatus).not.toHaveBeenCalled();
  });

  it("goes by what the dues are when it saves, not when the message came in", async () => {
    const charge = { object: "charge", payment_intent: "pi_1", refunded: false, amount_refunded: 1000 };
    db.duesPayment.findFirst.mockResolvedValue({ ...dues, status: "PAID", stripePaymentIntentId: "pi_1" });
    whileLocked(async () => ({ ...dues, status: "PENDING", stripePaymentIntentId: "pi_1" })); // fully refunded meanwhile
    await send(connectWebhook, event("charge.refunded", charge), "whsec_connect");
    expect(service.setDuesStatus).not.toHaveBeenCalled();

    db.duesPayment.findFirst.mockResolvedValue({ ...dues });
    whileLocked(async () => ({ ...dues, status: "PAID", notes: "Cash" })); // settled by hand meanwhile
    await send(connectWebhook, event("checkout.session.completed", paidSession), "whsec_connect");
    expect(service.setDuesStatus).toHaveBeenCalledTimes(1);
    expect(service.setDuesStatus).toHaveBeenCalledWith("d1", "c1", "PAID", expect.stringMatching(/already.*pi_1/i), { system: "Stripe" });
    expect(sendDuesReceipt).not.toHaveBeenCalled();
  });

  it("asks Stripe to send a refund again when it arrives before its payment", async () => {
    const early = { object: "charge", payment_intent: "pi_1", refunded: true, amount_refunded: 28550, metadata: { duesPaymentId: "d1" } };
    const refundBeforePayment = (found: object | null) =>
      db.duesPayment.findFirst.mockImplementation(async ({ where }: { where: Record<string, string> }) =>
        where.stripePaymentIntentId ? null : found);
    const send1 = (charge: object) => send(connectWebhook, event("charge.refunded", charge), "whsec_connect");

    refundBeforePayment({ ...dues });
    expect((await send1(early)).status).toBe(500);
    expect(service.setDuesStatus).not.toHaveBeenCalled();
    // Nothing to wait for: the payment was only noted, the dues are gone, or it's the chapter's own sale
    refundBeforePayment({ ...dues, notes: "Check it in Stripe (pi_1)." });
    expect((await send1(early)).status).toBe(200);
    refundBeforePayment(null);
    expect((await send1(early)).status).toBe(200);
    expect((await send1({ ...early, metadata: {} })).status).toBe(200);
  });

  it("marks dues owed again after a full refund, and only notes a partial one", async () => {
    db.duesPayment.findFirst.mockResolvedValue({ ...dues, status: "PAID", stripePaymentIntentId: "pi_1" });
    const charge = { object: "charge", payment_intent: "pi_1", currency: "usd" };
    await send(connectWebhook, event("charge.refunded", { ...charge, refunded: false, amount_refunded: 1000 }), "whsec_connect");
    expect(service.setDuesStatus).toHaveBeenLastCalledWith("d1", "c1", "PAID", expect.stringMatching(/\$10\.00/), { system: "Stripe" });
    await send(connectWebhook, event("charge.refunded", { ...charge, refunded: true, amount_refunded: 28550 }), "whsec_connect");
    expect(service.setDuesStatus).toHaveBeenCalledWith("d1", "c1", "PENDING", "Refunded online", { system: "Stripe" });
  });

  it("asks Stripe again whether the chapter can take cards when its account changes", async () => {
    stripeCalls.retrieveAccount.mockResolvedValue({
      ...activeAccount,
      configuration: { merchant: { capabilities: { card_payments: { status: "restricted" } } } },
    });
    await send(connectWebhook, event("account.updated", { id: "acct_1" }), "whsec_connect");
    expect(db.chapter.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { stripeConnectReady: false } });
  });

  it("forgets the account when the chapter removes GreekDash from it", async () => {
    await send(connectWebhook, event("account.application.deauthorized", { id: "ca_1" }), "whsec_connect");
    expect(db.chapter.update).toHaveBeenCalledWith({
      where: { id: "c1" }, data: { stripeConnectAccountId: null, stripeConnectReady: false },
    });
  });

  it("asks Stripe to try again when saving fails", async () => {
    service.setDuesStatus.mockRejectedValue(new Error("database down"));
    const res = await send(connectWebhook, event("checkout.session.completed", paidSession), "whsec_connect");
    expect(res.status).toBe(500);
  });
});

it("won't let a chapter's account message give the chapter a free plan", async () => {
  const forged = { ...paidSession, subscription: "sub_1", metadata: { membershipId: "m", chapterId: "c1" } };
  const res = await send(platformWebhook, event("checkout.session.completed", forged), "whsec_platform");
  expect(res.status).toBe(400);
  expect(db.subscription.create).not.toHaveBeenCalled();
});

describe("paying dues", () => {
  it("opens a payment page on the chapter's own account", async () => {
    signedInAs("u1", "MEMBER");
    const res = await startCheckout(post(), params());
    expect((await res.json()).checkoutUrl).toBe("https://checkout.stripe.com/c/cs_new");
    const [body, options] = stripeCalls.createSession.mock.calls[0];
    expect(options.stripeAccount).toBe("acct_1");
    expect(body.line_items[0].price_data.unit_amount).toBe(28550);
    expect(body.metadata).toEqual({ duesPaymentId: "d1" });
    expect(body.payment_intent_data?.application_fee_amount).toBeUndefined();
    expect(body.success_url).toBe("https://www.example.com/abc/portal/finance/dues?payment=success&dues=d1");
    expect(body.payment_intent_data.metadata).toEqual({ duesPaymentId: "d1" });
    expect(db.duesPayment.updateMany.mock.calls[0][0].data.stripeCheckoutSessionId).toBe("cs_new");
  });

  it("closes the new page if an officer changed the dues while it was opening", async () => {
    signedInAs("u1", "MEMBER");
    db.duesPayment.updateMany.mockResolvedValue({ count: 0 });
    const res = await startCheckout(post(), params());
    expect(res.status).toBe(409);
    expect(await res.json()).not.toHaveProperty("checkoutUrl");
    expect(stripeCalls.expireSession).toHaveBeenCalledWith("cs_new", {}, { stripeAccount: "acct_1" });
    // It only counts as unchanged if what is owed and whether it is owed are the same
    expect(db.duesPayment.updateMany.mock.calls[0][0].where).toMatchObject({ id: "d1", status: "PENDING", amount: 285.5 });
  });

  it("won't open one for somebody else's dues, unless you run the chapter", async () => {
    signedInAs("u2", "MEMBER");
    expect((await startCheckout(post(), params())).status).toBe(404);
    signedInAs("u2", "ADMIN");
    expect((await startCheckout(post(), params())).status).toBe(200);
  });

  it("won't open one until the chapter can take cards", async () => {
    signedInAs("u1", "MEMBER");
    stripeCalls.retrieveAccount.mockResolvedValue({ id: "acct_1", configuration: { merchant: { capabilities: { card_payments: { status: "pending" } } } } });
    expect((await startCheckout(post(), params())).status).toBe(409);
    expect(stripeCalls.createSession).not.toHaveBeenCalled();
  });

  const withSession = (session: object) => {
    signedInAs("u1", "MEMBER");
    db.duesPayment.findFirst.mockResolvedValue({ ...dues, stripeCheckoutSessionId: "cs_1" });
    stripeCalls.retrieveSession.mockResolvedValue(session);
  };

  it("sends the member back to a page that is still open", async () => {
    withSession({ ...paidSession, status: "open", payment_status: "unpaid", url: "https://checkout.stripe.com/c/cs_1" });
    expect((await (await startCheckout(post(), params())).json()).checkoutUrl).toBe("https://checkout.stripe.com/c/cs_1");
    expect(stripeCalls.createSession).not.toHaveBeenCalled();
  });

  it("makes a new page when the old one ran out", async () => {
    withSession({ ...paidSession, status: "expired", payment_status: "unpaid" });
    expect((await startCheckout(post(), params())).status).toBe(200);
    expect(stripeCalls.createSession).toHaveBeenCalled();
  });

  it("won't charge twice when Stripe's message is late", async () => {
    withSession(paidSession);
    expect((await startCheckout(post(), params())).status).toBe(409);
    expect(service.setDuesStatus).toHaveBeenCalledWith("d1", "c1", "PAID", "Paid online", { system: "Stripe" }, "pi_1");
    expect(stripeCalls.createSession).not.toHaveBeenCalled();
  });

  it("won't charge twice while a bank payment is on its way, but lets a failed one try again", async () => {
    withSession({ ...paidSession, payment_status: "unpaid", payment_intent: { id: "pi_1", status: "processing" } });
    expect((await startCheckout(post(), params())).status).toBe(409);
    withSession({ ...paidSession, payment_status: "unpaid", payment_intent: { id: "pi_1", status: "requires_payment_method" } });
    expect((await startCheckout(post(), params())).status).toBe(200);
  });
});

describe("an officer changing dues while a payment page is open", () => {
  const patchPaid = () => setStatus(new NextRequest("https://www.example.com/x", {
    method: "PATCH", body: JSON.stringify({ status: "PAID" }),
  }), params());
  const withSession = (session: object) => {
    signedInAs("a1", "ADMIN");
    db.duesPayment.findFirst.mockResolvedValue({ ...dues, stripeCheckoutSessionId: "cs_1" });
    stripeCalls.retrieveSession.mockResolvedValue(session);
  };

  it("closes the page first, so the member can't pay again", async () => {
    withSession({ ...paidSession, status: "open", payment_status: "unpaid" });
    expect((await patchPaid()).status).toBe(200);
    expect(stripeCalls.expireSession).toHaveBeenCalledWith("cs_1", {}, { stripeAccount: "acct_1" });
  });

  it("stops the change when the member has just paid", async () => {
    withSession(paidSession);
    expect((await patchPaid()).status).toBe(409);
    const res = await deleteDues(new NextRequest("https://www.example.com/x", { method: "DELETE" }), params());
    expect(res.status).toBe(409);
    expect(service.deleteDuesPayment).not.toHaveBeenCalled();
  });

  it("closes a page that opened just before the change was saved", async () => {
    signedInAs("a1", "ADMIN");
    const saved = { id: "d1", chapterId: "c1", stripeCheckoutSessionId: "cs_late" };
    stripeCalls.retrieveSession.mockResolvedValue({ ...paidSession, id: "cs_late", status: "open", payment_status: "unpaid" });
    service.setDuesStatus.mockResolvedValue(saved);
    expect((await patchPaid()).status).toBe(200);
    service.deleteDuesPayment.mockResolvedValue(saved);
    await deleteDues(new NextRequest("https://www.example.com/x", { method: "DELETE" }), params());
    service.updateDuesPayment.mockResolvedValue(saved);
    await editDues(new NextRequest("https://www.example.com/x", { method: "PATCH", body: JSON.stringify({ amount: 10 }) }), params());
    expect(stripeCalls.expireSession.mock.calls.map(([id]) => id)).toEqual(["cs_late", "cs_late", "cs_late"]);
  });

  it("doesn't ask Stripe about dues that never had a payment page", async () => {
    signedInAs("a1", "ADMIN");
    expect((await patchPaid()).status).toBe(200);
    expect(stripeCalls.retrieveSession).not.toHaveBeenCalled();
  });
});

describe("connecting a chapter's Stripe account", () => {
  const unconnected = { ...chapter, stripeConnectAccountId: null, stripeConnectReady: false };

  it("is for the owner only, because it decides where the money goes", async () => {
    for (const role of ["MEMBER", "ADMIN"]) {
      signedInAs("a1", role);
      expect((await connect(post(), params())).status).toBe(403);
    }
    expect(stripeCalls.createAccount).not.toHaveBeenCalled();
  });

  it("makes an account the chapter controls, where Stripe carries the losses", async () => {
    signedInAs("o1", "OWNER");
    db.chapter.findUnique.mockResolvedValue(unconnected);
    db.membership.findFirst.mockResolvedValue({ role: "OWNER", chapter: unconnected });
    stripeCalls.createAccount.mockResolvedValue({ id: "acct_new" });
    const res = await connect(post(), params());
    expect((await res.json()).url).toBe("https://connect.stripe.com/setup/1");
    expect(stripeCalls.createAccount.mock.calls[0][0]).toMatchObject({
      dashboard: "full",
      defaults: { responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
    });
    expect(db.chapter.updateMany).toHaveBeenCalledWith({
      where: { id: "c1", stripeConnectAccountId: null }, data: { stripeConnectAccountId: "acct_new" },
    });
  });

  it("picks up where an unfinished setup stopped", async () => {
    signedInAs("o1", "OWNER");
    const res = await resumeSetup(new NextRequest("https://www.example.com/x"), params());
    expect(res.headers.get("location")).toBe("https://connect.stripe.com/setup/1");
    expect(stripeCalls.createAccount).not.toHaveBeenCalled();
    expect(stripeCalls.createLink.mock.calls[0][0].account).toBe("acct_1");
  });
});
