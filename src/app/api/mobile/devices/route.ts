import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { prisma } from "@/lib/db";
import { isPushToken } from "@/lib/push";

async function readRequest(request: Request) {
  const [session, body] = await Promise.all([
    getServerSession(authOptions),
    request.json().catch(() => null),
  ]);
  return { userId: session?.user?.id, token: body?.token };
}

/** Turns notifications on for this phone. */
export async function POST(request: Request) {
  const { userId, token } = await readRequest(request);
  if (!userId) return NextResponse.json({ error: "Please sign in again" }, { status: 401 });
  if (!isPushToken(token)) return NextResponse.json({ error: "Invalid phone" }, { status: 400 });

  try {
    // One phone belongs to whoever signed in on it last
    await prisma.pushDevice.upsert({
      where: { token },
      create: { token, userId },
      update: { userId, receiptId: null },
    });
    return NextResponse.json({ on: true });
  } catch (error) {
    console.error("Error saving a phone:", error);
    return NextResponse.json({ error: "Could not turn on notifications" }, { status: 500 });
  }
}

/** Turns notifications off for this phone. */
export async function DELETE(request: Request) {
  const { userId, token } = await readRequest(request);
  if (!userId) return NextResponse.json({ error: "Please sign in again" }, { status: 401 });
  if (!isPushToken(token)) return NextResponse.json({ error: "Invalid phone" }, { status: 400 });

  try {
    await prisma.pushDevice.deleteMany({ where: { token, userId } });
    return NextResponse.json({ on: false });
  } catch (error) {
    console.error("Error removing a phone:", error);
    return NextResponse.json({ error: "Could not turn off notifications" }, { status: 500 });
  }
}
