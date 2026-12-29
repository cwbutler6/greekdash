/**
 * Online payments stay off unless this is set to exactly "true".
 *
 * Do not turn it on until each chapter has its own Stripe account. Today every
 * chapter's dues and donations land in one shared GreekDash account, and dues
 * paid through Stripe are never marked as paid.
 */
export const ONLINE_PAYMENTS_ENABLED =
  process.env.NEXT_PUBLIC_ONLINE_PAYMENTS_ENABLED === "true";
