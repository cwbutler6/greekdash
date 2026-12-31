import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { checkPassword } from "@/lib/check-password";
import { deleteAccount } from "@/lib/delete-account";
import { mobileSession } from "@/lib/mobile-session";
import { signInLimiter } from "@/lib/rate-limit";
import { TOO_MANY_TRIES } from "@greekdash/shared/sign-in";

const signedOut = () => NextResponse.json({ error: "Please sign in again" }, { status: 401 });

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const current = session?.user?.id && (await mobileSession(session.user.id));
    return current ? NextResponse.json(current) : signedOut();
  } catch (error) {
    console.error("Error reading the app session:", error);
    return NextResponse.json({ error: "Could not load your account" }, { status: 500 });
  }
}

/** Deletes the signed-in person's account. Asks for the password again. */
export async function DELETE(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || !session.user.email) return signedOut();

    if (!signInLimiter.check(`delete_${session.user.id}`).allowed) {
      return NextResponse.json({ error: TOO_MANY_TRIES }, { status: 429 });
    }
    const { password } = (await request.json().catch(() => null)) ?? {};
    const user = typeof password === "string" ? await checkPassword(session.user.email, password) : null;
    if (user?.id !== session.user.id) {
      return NextResponse.json({ error: "That password is not right" }, { status: 400 });
    }

    const { problem } = await deleteAccount(user.id);
    return problem
      ? NextResponse.json({ error: problem }, { status: 409 })
      : NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Error deleting an account:", error);
    return NextResponse.json({ error: "Could not delete your account. Please try again." }, { status: 500 });
  }
}
