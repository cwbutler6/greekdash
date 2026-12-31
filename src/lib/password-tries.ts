import { createHmac } from "node:crypto";
import { prisma } from "@/lib/db";

const MAX_TRIES = 10;
const WINDOW_MINUTES = 15;

// The table never holds an email or network address that can be read back
const scramble = (who: string) => createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "").update(who).digest("hex");

/**
 * Counts a password try, and says whether it may go ahead: 10 in 15 minutes.
 * One statement, so tries made at the same moment are all counted.
 */
export async function mayTryPassword(who: string): Promise<boolean> {
  const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "PasswordTries" AS tries ("key", "count", "resetAt")
    VALUES (${scramble(who)}, 1, (now() AT TIME ZONE 'UTC') + make_interval(mins => ${WINDOW_MINUTES}::int))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN tries."resetAt" < EXCLUDED."resetAt" - make_interval(mins => ${WINDOW_MINUTES}::int)
        THEN 1 ELSE LEAST(tries."count" + 1, ${MAX_TRIES + 1}::int) END,
      "resetAt" = CASE WHEN tries."resetAt" < EXCLUDED."resetAt" - make_interval(mins => ${WINDOW_MINUTES}::int)
        THEN EXCLUDED."resetAt" ELSE tries."resetAt" END
    RETURNING "count"`;
  return count <= MAX_TRIES;
}

/** Starts the count again after the right password, and clears out everyone's old counts. */
export async function clearPasswordTries(who: string) {
  await prisma.passwordTries.deleteMany({
    where: { OR: [{ key: scramble(who) }, { resetAt: { lt: new Date() } }] },
  });
}
