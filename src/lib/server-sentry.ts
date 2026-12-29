import type * as SentrySdk from '@sentry/nextjs';

/**
 * Sentry on the server, null in the browser.
 *
 * Shared code (the logger) runs in both places. The bundler replaces
 * `typeof window` at build time, so the browser never downloads the SDK.
 */
export const serverSentry: typeof SentrySdk | null =
  typeof window === 'undefined'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@sentry/nextjs') as typeof SentrySdk)
    : null;
