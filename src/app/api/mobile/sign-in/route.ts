import { NextResponse } from "next/server";
import { checkPassword } from "@/lib/check-password";
import { mobileSession } from "@/lib/mobile-session";
import { getClientIP, signInLimiter } from "@/lib/rate-limit";
import { normalizeEmail } from "@/lib/user-lookup";

/** Signs in the phone app. It sends the token back as "Authorization: Bearer ..." (see middleware.ts). */
export async function POST(request: Request) {
  const { email, password } = (await request.json().catch(() => null)) ?? {};
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return NextResponse.json({ error: "Enter your email and password" }, { status: 400 });
  }

  const limitKey = `${getClientIP(request)}_${normalizeEmail(email)}`;
  if (!signInLimiter.check(limitKey).allowed) {
    return NextResponse.json({ error: "Too many tries. Wait 15 minutes and try again." }, { status: 429 });
  }

  try {
    const user = await checkPassword(email, password);
    const session = user && (await mobileSession(user.id));
    if (!session) {
      return NextResponse.json({ error: "That email and password don't match" }, { status: 401 });
    }
    signInLimiter.reset(limitKey);
    return NextResponse.json(session);
  } catch (error) {
    console.error("Error signing in to the app:", error);
    return NextResponse.json({ error: "Could not sign you in. Please try again." }, { status: 500 });
  }
}
