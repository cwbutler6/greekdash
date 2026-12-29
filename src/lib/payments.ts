import { NextResponse } from "next/server";
import { ONLINE_PAYMENTS_ENABLED } from "@/lib/payments-flag";

/**
 * Response for any route that would start a payment, read the shared Stripe
 * balance or send a payout while online payments are off.
 * Returns null when payments are on, so routes can carry on as normal.
 */
export function paymentsOffResponse(): NextResponse | null {
  if (ONLINE_PAYMENTS_ENABLED) return null;

  const message = "Online payments are turned off right now.";
  return NextResponse.json({ error: message, message }, { status: 503 });
}
