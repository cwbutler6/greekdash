import { NextResponse } from "next/server";
import { ONLINE_PAYMENTS_ENABLED } from "@/lib/payments-flag";
import { ONLINE_DUES_ENABLED } from "@/lib/online-dues-flag";

/**
 * Response for any route that would sell a GreekDash plan while those are off.
 * Returns null when payments are on, so routes can carry on as normal.
 */
export function paymentsOffResponse(): NextResponse | null {
  if (ONLINE_PAYMENTS_ENABLED) return null;

  return offResponse();
}

/** The same for dues, which have their own switch */
export function onlineDuesOffResponse(): NextResponse | null {
  return ONLINE_DUES_ENABLED ? null : offResponse();
}

function offResponse() {
  const message = "Online payments are turned off right now.";
  return NextResponse.json({ error: message, message }, { status: 503 });
}
