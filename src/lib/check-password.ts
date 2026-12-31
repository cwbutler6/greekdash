import { compare } from "bcrypt";
import { prisma } from "@/lib/db";
import { getClientIP, signInLimiter } from "@/lib/rate-limit";
import { findUserIdByEmail, normalizeEmail } from "@/lib/user-lookup";
import { TOO_MANY_TRIES } from "@greekdash/shared/sign-in";

export class TooManyTries extends Error {
  message = TOO_MANY_TRIES;
}

/** checkPassword for the sign-in forms: after 10 wrong tries, that person has to wait. */
export async function signInWithPassword(email: string, password: string, headers: Headers) {
  const limitKey = `${getClientIP({ headers })}_${normalizeEmail(email)}`;
  if (!signInLimiter.check(limitKey).allowed) throw new TooManyTries();
  const user = await checkPassword(email, password);
  if (user) signInLimiter.reset(limitKey);
  return user;
}

/** The account an email and password belong to, or null if they don't match one. */
export async function checkPassword(email?: string, password?: string) {
  if (!email || !password) return null;
  const userId = await findUserIdByEmail(email);
  const user = userId === null ? null : await prisma.user.findUnique({
    where: { id: userId },
    omit: { password: false },
  });
  return user?.password && (await compare(password, user.password)) ? user : null;
}
