import type Stripe from "stripe";
import type { Actor } from "@/lib/change-history";
import { prisma } from "@/lib/db";
import {
  changeOrder,
  recordOnlinePayment,
  recordOnlineRefund,
  TicketError,
  type OrderChange,
} from "@/lib/events/tickets";
import { appUrl, canPayOnline, createChapterCheckout, getChapterCheckout, refreshStripeStatus } from "@/lib/stripe-connect";
import stripe from "@/lib/stripe";

/** Stripe's smallest card payment */
const MIN_CENTS = 50;

type Payable = {
  totalCents: number;
  paymentStatus: string;
  canceledAt: Date | null;
  event: { status: string };
  chapter: Parameters<typeof canPayOnline>[0];
};

/** Whether a buyer should see a button to pay for this order online */
export function canPayOrderOnline({ chapter, event, ...order }: Payable) {
  return (
    canPayOnline(chapter) &&
    order.paymentStatus === "UNPAID" &&
    !order.canceledAt &&
    order.totalCents >= MIN_CENTS &&
    event.status !== "CANCELED"
  );
}

/**
 * Opens the Stripe page where one order is paid, on the chapter's own account.
 * Goes back to the same page if it is still open, and never opens a second one
 * once money is in or on its way.
 */
export async function openTicketCheckout(token: string): Promise<string> {
  const order = await prisma.eventOrder.findUnique({
    where: { token },
    include: { event: true, chapter: true, tickets: { include: { ticketType: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!order) throw new TicketError("These tickets don't exist any more", 404);
  if (order.paymentStatus !== "UNPAID" || order.canceledAt) {
    throw new TicketError("There is nothing to pay for these tickets. Refresh the page.", 409);
  }
  const { chapter, event } = order;
  const stripeAccount = chapter.stripeConnectAccountId;
  if (!stripeAccount || !canPayOrderOnline(order) || !(await refreshStripeStatus(chapter))) {
    throw new TicketError("These tickets can't be paid online. Please ask the chapter how to pay.", 409);
  }

  if (order.stripeCheckoutSessionId) {
    const session = await getChapterCheckout(order.stripeCheckoutSessionId, stripeAccount);
    if (session?.status === "open" && session.url) return session.url;
    if (session?.status === "complete") {
      await refuseIfPaid(session, chapter.id);
      if (session.payment_status === "paid") {
        throw new TicketError("Money for these tickets already came in. Ask the chapter to check it.", 409);
      }
    }
  }

  // One line for each kind of ticket, at the price it had when it was ordered
  const items = new Map<string, { name: string; unitCents: number; quantity: number }>();
  for (const { ticketType, priceCents } of order.tickets) {
    if (priceCents === 0) continue;
    const key = `${ticketType.id}-${priceCents}`;
    const item = items.get(key) ?? { name: `${event.title} - ${ticketType.name}`, unitCents: priceCents, quantity: 0 };
    items.set(key, { ...item, quantity: item.quantity + 1 });
  }
  const page = appUrl(`/${chapter.slug}/tickets/${token}`);
  const session = await createChapterCheckout(
    stripeAccount,
    {
      items: [...items.values()],
      email: order.buyerEmail,
      metadata: { ticketOrderId: order.id },
      successUrl: `${page}?payment=success`,
      cancelUrl: page,
    },
    // Two clicks at once get the same page, but any change to the order gets a new one
    `tickets-${order.id}-${order.updatedAt.getTime()}`
  );
  if (!session.url) throw new Error("Stripe did not return a payment page");

  // The order may have been settled, canceled or deleted while Stripe answered
  const { count } = await prisma.eventOrder.updateMany({
    where: {
      id: order.id,
      paymentStatus: "UNPAID",
      canceledAt: null,
      event: { status: { not: "CANCELED" } },
      OR: [{ stripeCheckoutSessionId: order.stripeCheckoutSessionId }, { stripeCheckoutSessionId: session.id }],
    },
    data: { stripeCheckoutSessionId: session.id },
  });
  if (count === 0) {
    await expire(session.id, stripeAccount);
    throw new TicketError("These tickets just changed. Refresh the page and try again.", 409);
  }
  return session.url;
}

/**
 * Closes the payment page an unpaid order may have open, and returns its ID.
 * Throws if money is already in or on its way. Whoever then changes the order
 * compares the ID while holding the order, so a page opened in between is caught.
 */
export async function closeTicketCheckout(where: { id: string; eventId: string }): Promise<string | null> {
  const order = await prisma.eventOrder.findFirst({ where, include: { chapter: true } });
  if (!order?.stripeCheckoutSessionId || order.paymentStatus !== "UNPAID" || order.canceledAt) return null;
  const sessionId = order.stripeCheckoutSessionId;
  const stripeAccount = order.chapter.stripeConnectAccountId;
  if (!stripeAccount) return sessionId; // Disconnected since, so the page is out of reach

  let session = await getChapterCheckout(sessionId, stripeAccount);
  if (session?.status === "open") session = await expire(sessionId, stripeAccount);
  if (session?.status === "complete") await refuseIfPaid(session, order.chapterId);
  return sessionId;
}

/** Closes every open payment page of an event that was just canceled */
export async function closeEventCheckouts(eventId: string) {
  const orders = await prisma.eventOrder.findMany({
    where: { eventId, paymentStatus: "UNPAID", canceledAt: null, stripeCheckoutSessionId: { not: null } },
    select: { id: true },
  });
  for (const { id } of orders) {
    try {
      await closeTicketCheckout({ id, eventId });
    } catch (error) {
      // The event stays canceled. Money that came in is on the guest list, so an officer can give it back.
      console.error(`Could not close the payment page of ticket order ${id}:`, error);
    }
  }
}

/** changeOrder, after making sure the buyer can't still pay for what is being settled or canceled */
export async function settleOrder(where: { id: string; eventId: string }, change: OrderChange, actor: Actor) {
  const closesPage = change.action === "paid" || change.action === "cancel";
  return changeOrder(where, change, actor, closesPage ? await closeTicketCheckout(where) : null);
}

/** Records a payment as soon as the buyer comes back, in case Stripe's message is slow */
export async function recordReturningBuyer(token: string) {
  try {
    const order = await prisma.eventOrder.findUnique({ where: { token }, include: { chapter: true } });
    if (order?.paymentStatus !== "UNPAID" || !order.stripeCheckoutSessionId || !order.chapter.stripeConnectAccountId) return;
    const session = await getChapterCheckout(order.stripeCheckoutSessionId, order.chapter.stripeConnectAccountId);
    if (session) await recordTicketPayment(session, order.chapterId);
  } catch (error) {
    // Stripe's own message will still record it, so the buyer should see their tickets now
    console.error("Could not check a ticket payment:", error);
  }
}

/**
 * Marks an order paid from a finished Stripe payment. Safe to call twice.
 * `chapterId` must come from the Stripe account that took the money, never from
 * the payment's own details, which a chapter can write itself.
 */
export async function recordTicketPayment(session: Stripe.Checkout.Session, chapterId: string) {
  const orderId = session.metadata?.ticketOrderId;
  if (!orderId || session.payment_status !== "paid") return null;
  const paymentId = idOf(session.payment_intent);
  if (!paymentId) throw new Error(`Stripe payment ${session.id} has no payment ID`);
  return recordOnlinePayment({
    orderId,
    chapterId,
    paymentId,
    cents: session.currency === "usd" ? session.amount_total ?? 0 : null,
  });
}

/** Records money the chapter gave back in its Stripe dashboard */
export async function recordTicketRefund(charge: Stripe.Charge, chapterId: string) {
  const orderId = charge.metadata?.ticketOrderId;
  const paymentId = idOf(charge.payment_intent);
  if (!orderId || !paymentId) return;
  await recordOnlineRefund({ orderId, chapterId, paymentId, cents: charge.amount_refunded, isFull: charge.refunded });
}

const idOf = (payment: string | { id: string } | null) => (typeof payment === "string" ? payment : payment?.id);

/** Throws when a finished payment page means money is in or coming */
async function refuseIfPaid(session: Stripe.Checkout.Session, chapterId: string) {
  if (session.payment_status === "paid") {
    const result = await recordTicketPayment(session, chapterId);
    if (result === "paid") throw new TicketError("These tickets were just paid online. Refresh the page to see it.", 409);
    return; // Noted on the order for an officer to look at
  }
  if (typeof session.payment_intent === "object" && session.payment_intent?.status === "processing") {
    throw new TicketError("A bank payment for these tickets is on its way. It can take a few days to clear.", 409);
  }
}

/** Closes a payment page. If the buyer finished it a moment earlier, returns it as it is now. */
async function expire(sessionId: string, stripeAccount: string): Promise<Stripe.Checkout.Session | null> {
  try {
    return await stripe.checkout.sessions.expire(sessionId, {}, { stripeAccount });
  } catch (error) {
    const session = await getChapterCheckout(sessionId, stripeAccount);
    if (session?.status === "open") throw error;
    return session;
  }
}
