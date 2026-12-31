import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth-options";
import { prisma } from "@/lib/db";
import { isPushAddress } from "@/lib/push";

const deviceSchema = z.object({
  endpoint: z.string().max(2000).refine(isPushAddress),
  keys: z.object({
    // Sizes are fixed by the web push standard: 65 and 16 bytes, base64url
    p256dh: z.string().regex(/^[\w-]{87}=?$/),
    auth: z.string().regex(/^[\w-]{22}(==)?$/),
  }),
});

// POST: send this person's notifications to this phone or browser
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in to turn on notifications" }, { status: 401 });
  }
  const parsed = deviceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "This browser's notifications aren't supported" }, { status: 400 });
  }
  const { endpoint, keys } = parsed.data;
  // A phone belongs to whoever signed in on it last
  const device = { userId: session.user.id, p256dh: keys.p256dh, auth: keys.auth };
  await prisma.pushDevice.upsert({
    where: { endpoint },
    create: { endpoint, ...device },
    update: device,
  });
  return NextResponse.json({ on: true });
}

// DELETE: stop sending to this phone or browser
export async function DELETE(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in to change notifications" }, { status: 401 });
  }
  const endpoint = (await request.json().catch(() => null))?.endpoint;
  if (typeof endpoint !== "string") {
    return NextResponse.json({ error: "Missing device" }, { status: 400 });
  }
  await prisma.pushDevice.deleteMany({ where: { endpoint, userId: session.user.id } });
  return NextResponse.json({ on: false });
}
