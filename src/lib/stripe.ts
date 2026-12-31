import Stripe from 'stripe';

/**
 * Stripe client for server-side operations
 * IMPORTANT: Only use this in server components or API routes
 */
// Uses the API version this release of the Stripe package was made for
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

export default stripe;
