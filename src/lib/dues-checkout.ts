import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import stripe from "@/lib/stripe";
import type { Actor } from "@/lib/change-history";
import { sendDuesReceipt } from "@/lib/dues-emails";
import { financeService } from "@/lib/services/finance-service";
import { appUrl, createChapterCheckout, refreshStripeStatus } from "@/lib/stripe-connect";
import { formatCurrency, formatDay } from "@/lib/utils/format";

const STRIPE: Actor = { system: "Stripe" };
const inCents = (dollars: number) => Math.round(dollars * 100);

type OpenedCheckout = { url: string } | { problem: string };

/**
 * Opens the Stripe page where one due is paid, on the chapter's own account.
 * Goes back to the same page if it is still open, and never opens a second one
 * once money is in or on its way.
 */
export async function openDuesCheckout(duesPaymentId: string, chapterId: string): Promise<OpenedCheckout> {
  const dues = await prisma.duesPayment.findFirst({
    where: { id: duesPaymentId, chapterId },
    include: { user: true, duesPlan: true, chapter: true },
  });
  if (!dues) return { problem: "Dues not found" };
  if (dues.status === "PAID" || dues.status === "WAIVED") return { problem: "These dues are already settled" };

  const { chapter } = dues;
  const stripeAccount = chapter.stripeConnectAccountId;
  if (!stripeAccount || !(await refreshStripeStatus(chapter))) {
    return { problem: "This chapter can't take online payments yet. Please contact your treasurer." };
  }

  if (dues.stripeCheckoutSessionId) {
    const session = await getSession(dues.stripeCheckoutSessionId, stripeAccount);
    if (session?.status === "open") {
      if (session.amount_total === inCents(dues.amount) && session.url) return { url: session.url };
      await stripe.checkout.sessions.expire(session.id, {}, { stripeAccount });
    } else if (session?.status === "complete") {
      const problem = await checkFinishedSession(session, chapterId);
      if (problem) return { problem };
    }
  }

  const session = await createChapterCheckout(
    stripeAccount,
    {
      items: [{
        name: `${dues.duesPlan.name} - ${chapter.name}`,
        description: `Due ${formatDay(dues.dueDate)}`,
        unitCents: inCents(dues.amount),
        quantity: 1,
      }],
      email: dues.user.email,
      // Only the dues record: the person it belongs to can change when they join
      metadata: { duesPaymentId: dues.id },
      successUrl: appUrl(`/${chapter.slug}/portal/finance/dues?payment=success&dues=${dues.id}`),
      cancelUrl: appUrl(`/${chapter.slug}/portal/finance/dues`),
    },
    // Two clicks at once get the same page, but any change to the dues gets a new one
    `dues-${dues.id}-${dues.updatedAt.getTime()}`
  );
  if (!session.url) throw new Error("Stripe did not return a payment page");

  // An officer may have settled, edited or deleted the dues while Stripe answered
  const saved = await prisma.duesPayment.updateMany({
    where: {
      id: dues.id,
      chapterId,
      status: dues.status,
      amount: dues.amount,
      OR: [{ stripeCheckoutSessionId: dues.stripeCheckoutSessionId }, { stripeCheckoutSessionId: session.id }],
    },
    data: { stripeCheckoutSessionId: session.id, stripeCheckoutUrl: session.url },
  });
  if (saved.count === 0) {
    await stripe.checkout.sessions.expire(session.id, {}, { stripeAccount });
    return { problem: "These dues just changed. Refresh the page and try again." };
  }
  return { url: session.url };
}

/**
 * Call before an officer settles, edits or deletes dues. Closes a payment page
 * the member may still have open. Returns why the change has to wait, or null.
 */
export async function closeDuesCheckout(duesPaymentId: string, chapterId: string): Promise<string | null> {
  const dues = await prisma.duesPayment.findFirst({
    where: { id: duesPaymentId, chapterId },
    include: { chapter: true },
  });
  if (!dues?.stripeCheckoutSessionId || !dues.chapter.stripeConnectAccountId) return null;
  if (dues.status === "PAID" || dues.status === "WAIVED") return null;

  const stripeAccount = dues.chapter.stripeConnectAccountId;
  const session = await getSession(dues.stripeCheckoutSessionId, stripeAccount);
  if (session?.status === "open") {
    await stripe.checkout.sessions.expire(session.id, {}, { stripeAccount });
    return null;
  }
  return session?.status === "complete" ? checkFinishedSession(session, chapterId) : null;
}

/**
 * Call after the officer's change is saved, with the saved dues. Closes a page
 * that opened between closeDuesCheckout and the save. A page saved later than
 * that is closed by openDuesCheckout. The change stands even if this fails: a
 * payment that slips through gets a note on the dues when it arrives.
 */
export async function closeLateCheckout(
  dues: { id: string; chapterId: string; stripeCheckoutSessionId: string | null } | null
) {
  if (!dues?.stripeCheckoutSessionId) return;
  try {
    const chapter = await prisma.chapter.findUnique({ where: { id: dues.chapterId } });
    if (!chapter?.stripeConnectAccountId) return;
    const stripeAccount = chapter.stripeConnectAccountId;
    const session = await getSession(dues.stripeCheckoutSessionId, stripeAccount);
    if (session?.status === "open") await stripe.checkout.sessions.expire(session.id, {}, { stripeAccount });
  } catch (error) {
    console.error(`Could not close the payment page for dues ${dues.id}:`, error);
  }
}

/** Records a payment as soon as the member comes back, in case Stripe's message is slow */
export async function recordReturningPayment(duesPaymentId: string, chapterId: string, userId: string) {
  const dues = await prisma.duesPayment.findFirst({
    where: { id: duesPaymentId, chapterId, userId },
    include: { chapter: true },
  });
  if (!dues?.stripeCheckoutSessionId || !dues.chapter.stripeConnectAccountId) return;
  const session = await getSession(dues.stripeCheckoutSessionId, dues.chapter.stripeConnectAccountId);
  if (session) await recordDuesPayment(session, chapterId);
}

/** Says why a finished session blocks a new payment or an edit, or null if it doesn't */
async function checkFinishedSession(session: Stripe.Checkout.Session, chapterId: string): Promise<string | null> {
  if (session.payment_status === "paid") {
    const result = await recordDuesPayment(session, chapterId);
    // Already recorded and still owed means it was refunded since
    if (result === "already recorded") return null;
    return result === "marked paid"
      ? "These dues were just paid online. Refresh the page to see it."
      : "Money for these dues has already arrived online. Check the notes on them first.";
  }
  const payment = typeof session.payment_intent === "string" ? null : session.payment_intent;
  return payment?.status === "processing"
    ? "A bank payment for these dues is on its way. It can take a few days to clear."
    : null;
}

async function getSession(id: string, stripeAccount: string): Promise<Stripe.Checkout.Session | null> {
  try {
    return await stripe.checkout.sessions.retrieve(id, { expand: ["payment_intent"] }, { stripeAccount });
  } catch (error) {
    // The chapter has connected a different account since this page was made
    if ((error as { code?: string }).code === "resource_missing") return null;
    throw error;
  }
}

type RecordedPayment = "not dues" | "not paid yet" | "already recorded" | "needs a look" | "marked paid";

/**
 * Marks dues paid from a finished Stripe payment. Safe to call twice.
 * `chapterId` must come from the Stripe account that took the money, never from
 * the payment's own details, which a chapter can write itself.
 */
export async function recordDuesPayment(
  session: Stripe.Checkout.Session,
  chapterId: string
): Promise<RecordedPayment> {
  const duesPaymentId = session.metadata?.duesPaymentId;
  if (!duesPaymentId) return "not dues"; // The chapter's own sales in the same account
  if (session.payment_status !== "paid") return "not paid yet";

  const paymentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!paymentId) throw new Error(`Stripe payment ${session.id} has no payment ID`);
  const received = formatCurrency((session.amount_total ?? 0) / 100);

  let result: RecordedPayment = "not dues";
  await financeService.changeDuesStatus(duesPaymentId, chapterId, STRIPE, (dues) => {
    // Stripe's message and the member coming back both report the same payment
    if (dues.stripePaymentIntentId === paymentId || dues.notes?.includes(paymentId)) {
      result = "already recorded";
      return null;
    }
    if (dues.status === "PAID") {
      result = "needs a look";
      return {
        status: dues.status,
        notes: `${received} also came in online, but these dues were already paid. You may need to refund it in Stripe (${paymentId}).`,
      };
    }
    if (session.currency !== "usd" || session.amount_total !== inCents(dues.amount)) {
      result = "needs a look";
      return { status: dues.status, notes: `An online payment didn't match the amount owed. Check it in Stripe (${paymentId}).` };
    }
    result = "marked paid";
    return { status: "PAID", notes: "Paid online", stripePaymentIntentId: paymentId };
  });

  // TypeScript can't see that the function above sets this
  const outcome = result as RecordedPayment;
  if (outcome === "not dues") {
    console.error(`Stripe payment ${session.id} is for dues that are not in chapter ${chapterId}`);
  }
  if (outcome === "marked paid") await sendDuesReceipt(duesPaymentId);
  return outcome;
}

/** Puts dues back to owed after a full refund. A partial refund is only noted. */
export async function recordDuesRefund(charge: Stripe.Charge, chapterId: string) {
  const paymentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!paymentId) return;
  const dues = await prisma.duesPayment.findFirst({ where: { chapterId, stripePaymentIntentId: paymentId } });
  if (!dues) {
    // Stripe doesn't promise an order. If this payment is for dues but hasn't
    // been recorded yet, fail so that Stripe sends the refund again later.
    const duesPaymentId = charge.metadata?.duesPaymentId;
    const unrecorded = duesPaymentId
      && await prisma.duesPayment.findFirst({ where: { id: duesPaymentId, chapterId } });
    if (unrecorded && !unrecorded.notes?.includes(paymentId)) {
      throw new Error(`Refund of ${paymentId} arrived before its payment`);
    }
    return;
  }

  await financeService.changeDuesStatus(dues.id, chapterId, STRIPE, (current) => {
    if (current.status !== "PAID" || current.stripePaymentIntentId !== paymentId) return null;
    return charge.refunded
      ? { status: "PENDING", notes: "Refunded online" }
      : { status: "PAID", notes: `${formatCurrency(charge.amount_refunded / 100)} of this was refunded online.` };
  });
}
