import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import stripe from "@/lib/stripe";
import { prisma } from "@/lib/db";
import { recordChange } from "@/lib/change-history";
import { recordDuesPayment, recordDuesRefund } from "@/lib/dues-checkout";
import { recordTicketPayment, recordTicketRefund } from "@/lib/events/ticket-checkout";
import { refreshStripeStatus } from "@/lib/stripe-connect";
import { ensureWebhookIdempotency, markWebhookFailed, markWebhookProcessed } from "@/lib/webhook-idempotency";

/**
 * Stripe's messages about chapters' own accounts ("Connected accounts" in Stripe).
 * Messages about GreekDash's own account go to /api/webhooks/stripe.
 *
 * This keeps working while online dues are switched off, so a payment that was
 * already on its way is still recorded.
 */
export async function POST(req: NextRequest) {
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
      process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? ""
    );
  } catch (error) {
    console.error("Refused a Stripe message:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // Stripe also sends chapters' test payments to a live site. That isn't money.
  const siteIsLive = /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? "");
  if (!event.account || event.livemode !== siteIsLive) {
    return NextResponse.json({ received: true, message: "Ignored" });
  }

  const { shouldProcess, webhookEventId } = await ensureWebhookIdempotency(event);
  if (!shouldProcess) return NextResponse.json({ received: true, message: "Already processed" });

  try {
    await handle(event, event.account);
    await markWebhookProcessed(webhookEventId);
    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`Stripe message ${event.id} failed:`, message);
    await markWebhookFailed(webhookEventId, message);
    // Stripe sends it again later
    return NextResponse.json({ error: "Could not save this" }, { status: 500 });
  }
}

async function handle(event: Stripe.Event, accountId: string) {
  // The account decides which chapter this is about. A chapter runs its own
  // account, so nothing else in the message may choose one.
  const chapter = await prisma.chapter.findUnique({ where: { stripeConnectAccountId: accountId } });
  if (!chapter) return;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      // Each one skips payments that are not its own
      await recordDuesPayment(event.data.object, chapter.id);
      await recordTicketPayment(event.data.object, chapter.id);
      break;
    case "charge.refunded":
      await recordDuesRefund(event.data.object, chapter.id);
      await recordTicketRefund(event.data.object, chapter.id);
      break;
    case "account.updated":
      await refreshStripeStatus(chapter);
      break;
    case "account.application.deauthorized":
      await prisma.$transaction(async (tx) => {
        await tx.chapter.update({
          where: { id: chapter.id },
          data: { stripeConnectAccountId: null, stripeConnectReady: false },
        });
        await recordChange(tx, {
          chapterId: chapter.id,
          actor: { system: "Stripe" },
          action: "ledger.stripe_disconnected",
          summary: "Disconnected the chapter's Stripe account",
          recordId: accountId,
        });
      });
      break;
  }
}
