import { NextResponse } from "next/server";
import { signInWithPassword, TooManyTries } from "@/lib/check-password";
import { mobileSession } from "@/lib/mobile-session";

/** Signs in the phone app. It sends the token back as "Authorization: Bearer ..." (see middleware.ts). */
export async function POST(request: Request) {
  const { email, password } = (await request.json().catch(() => null)) ?? {};
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return NextResponse.json({ error: "Enter your email and password" }, { status: 400 });
  }

  try {
    const user = await signInWithPassword(email, password, request.headers);
    const session = user && (await mobileSession(user.id));
    if (!session) {
      return NextResponse.json({ error: "That email and password don't match" }, { status: 401 });
    }
    return NextResponse.json(session);
  } catch (error) {
    if (error instanceof TooManyTries) return NextResponse.json({ error: error.message }, { status: 429 });
    console.error("Error signing in to the app:", error);
    return NextResponse.json({ error: "Could not sign you in. Please try again." }, { status: 500 });
  }
}
