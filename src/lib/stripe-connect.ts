import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import stripe from "@/lib/stripe";
import { ONLINE_DUES_ENABLED } from "@/lib/online-dues-flag";
import { recordChange } from "@/lib/change-history";

/**
 * Each chapter has its own Stripe account, which it controls. Money members pay
 * goes straight there: GreekDash never holds it and takes no cut.
 */

type Connection = { stripeConnectAccountId: string | null; stripeConnectReady: boolean };

export const appUrl = (path: string) => `${process.env.NEXTAUTH_URL || "http://localhost:3000"}${path}`;

/** Whether members of this chapter should see a way to pay online */
export function canPayOnline(chapter: Connection) {
  return ONLINE_DUES_ENABLED && !!chapter.stripeConnectAccountId && chapter.stripeConnectReady;
}

/** Returns the chapter's Stripe account, making an empty one the first time */
export async function ensureStripeAccount(
  chapter: { id: string; name: string; stripeConnectAccountId: string | null },
  owner: { id: string; email?: string | null }
): Promise<string> {
  if (chapter.stripeConnectAccountId) return chapter.stripeConnectAccountId;

  const account = await stripe.v2.core.accounts.create({
    display_name: chapter.name,
    contact_email: owner.email ?? undefined,
    // The chapter gets the normal Stripe dashboard: its money, payouts and refunds
    dashboard: "full",
    identity: { country: "us" },
    defaults: {
      currency: "usd",
      // Stripe takes its fees from the chapter and covers its unpaid balances, not GreekDash
      responsibilities: { fees_collector: "stripe", losses_collector: "stripe" },
    },
    configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
    metadata: { chapterId: chapter.id },
  });

  // Two clicks at once: the first one saved wins, and the other account stays empty
  const saved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.chapter.updateMany({
      where: { id: chapter.id, stripeConnectAccountId: null },
      data: { stripeConnectAccountId: account.id },
    });
    if (count === 0) return false;
    await recordChange(tx, {
      chapterId: chapter.id,
      actor: { userId: owner.id },
      action: "ledger.stripe_connected",
      summary: "Started connecting the chapter's Stripe account",
      recordId: account.id,
    });
    return true;
  });
  if (saved) return account.id;
  const current = await prisma.chapter.findUniqueOrThrow({ where: { id: chapter.id } });
  if (!current.stripeConnectAccountId) throw new Error("The chapter's Stripe account was not saved");
  return current.stripeConnectAccountId;
}

/** A one-time link to the Stripe pages where the chapter fills in its details */
export async function createSetupLink(accountId: string, chapterSlug: string): Promise<string> {
  const link = await stripe.v2.core.accountLinks.create({
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        // Stripe sends people here when a link has run out, and we make a new one
        refresh_url: appUrl(`/api/chapters/${chapterSlug}/finance/stripe-connect`),
        return_url: appUrl(`/${chapterSlug}/admin/finance/dues`),
      },
    },
  });
  return link.url;
}

/** Asks Stripe whether the chapter can take cards, and remembers the answer */
export async function refreshStripeStatus(
  chapter: { id: string } & Connection
): Promise<boolean> {
  if (!chapter.stripeConnectAccountId) return false;
  const account = await stripe.v2.core.accounts.retrieve(chapter.stripeConnectAccountId, {
    include: ["configuration.merchant"],
  });
  const ready = account.configuration?.merchant?.capabilities?.card_payments?.status === "active";
  if (ready !== chapter.stripeConnectReady) {
    await prisma.chapter.update({ where: { id: chapter.id }, data: { stripeConnectReady: ready } });
  }
  return ready;
}

/**
 * Opens a payment page on the chapter's own account. Check refreshStripeStatus
 * first. When the money is in, Stripe tells /api/webhooks/stripe/connect, and
 * `metadata` is how that finds the record being paid for.
 */
export function createChapterCheckout(
  stripeAccount: string,
  page: {
    items: { name: string; description?: string; unitCents: number; quantity: number }[];
    email?: string | null;
    successUrl: string;
    cancelUrl: string;
    metadata: Record<string, string>;
    expiresAt?: Date;
  },
  idempotencyKey: string
): Promise<Stripe.Checkout.Session> {
  return stripe.checkout.sessions.create(
    {
      mode: "payment",
      // Otherwise Stripe also offers crypto and pay-later loans, and its Link wallet brings pay-later back.
      // Cards include Apple Pay and Google Pay.
      allowed_payment_method_types: ["card"],
      wallet_options: { link: { display: "never" } },
      customer_email: page.email ?? undefined,
      line_items: page.items.map(({ name, description, unitCents, quantity }) => ({
        price_data: { currency: "usd", product_data: { name, description }, unit_amount: unitCents },
        quantity,
      })),
      metadata: page.metadata,
      // Also on the charge, so a refund can be matched to its record
      payment_intent_data: { metadata: page.metadata },
      success_url: page.successUrl,
      cancel_url: page.cancelUrl,
      expires_at: page.expiresAt && Math.floor(page.expiresAt.getTime() / 1000),
    },
    { stripeAccount, idempotencyKey }
  );
}

/** A payment page opened earlier, or null if it isn't in the account the chapter has now */
export async function getChapterCheckout(id: string, stripeAccount: string): Promise<Stripe.Checkout.Session | null> {
  try {
    return await stripe.checkout.sessions.retrieve(id, { expand: ["payment_intent"] }, { stripeAccount });
  } catch (error) {
    // The chapter has connected a different account since this page was made
    if ((error as { code?: string }).code === "resource_missing") return null;
    throw error;
  }
}
