/**
 * Members can pay dues, and buyers event tickets, online only when this is set to exactly "true".
 *
 * Each chapter connects its own Stripe account and is paid straight into it.
 * This is separate from NEXT_PUBLIC_ONLINE_PAYMENTS_ENABLED, which covers paid
 * GreekDash plans and donations, and stays off.
 *
 * Read it on the server only: it is not sent to the browser.
 */
export const ONLINE_DUES_ENABLED = process.env.ONLINE_DUES_ENABLED === "true";
