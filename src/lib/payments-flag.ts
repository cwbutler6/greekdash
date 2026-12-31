/**
 * Paid GreekDash plans and donations stay off unless this is set to exactly "true".
 *
 * Do not turn it on yet: it locks finance pages behind a paid plan, and the
 * donation form has no working payment behind it. Dues have their own switch,
 * in online-dues-flag.ts.
 */
export const ONLINE_PAYMENTS_ENABLED =
  process.env.NEXT_PUBLIC_ONLINE_PAYMENTS_ENABLED === "true";
