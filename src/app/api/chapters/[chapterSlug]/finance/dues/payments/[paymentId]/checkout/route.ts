import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import { prisma } from "@/lib/db";
import { ACTIVE_MEMBER, isAdminRole } from "@/lib/chapter-access";
import { openDuesCheckout } from "@/lib/dues-checkout";
import { onlineDuesOffResponse } from "@/lib/payments";

// POST: open the page where these dues are paid. Members can pay their own;
// officers can make a link to send to anyone in the chapter.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string; paymentId: string }> }
) {
  const off = onlineDuesOffResponse();
  if (off) return off;

  try {
    const { chapterSlug, paymentId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_MEMBER },
    });
    const dues = membership && await prisma.duesPayment.findFirst({
      where: { id: paymentId, chapterId: membership.chapterId },
    });
    if (!dues || (dues.userId !== session.user.id && !isAdminRole(membership.role))) {
      return NextResponse.json({ error: "Dues not found" }, { status: 404 });
    }

    const result = await openDuesCheckout(dues.id, dues.chapterId);
    if ("problem" in result) {
      return NextResponse.json({ error: result.problem }, { status: 409 });
    }
    return NextResponse.json({ checkoutUrl: result.url });
  } catch (error) {
    console.error("Could not open a dues payment page:", error);
    return NextResponse.json({ error: "The payment page didn't open. Please try again." }, { status: 502 });
  }
}
