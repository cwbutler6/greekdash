import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { onlineDuesOffResponse } from "@/lib/payments";
import { appUrl, createSetupLink, ensureStripeAccount } from "@/lib/stripe-connect";

type Context = { params: Promise<{ chapterSlug: string }> };

// Owners only: whoever connects the account decides where members' money goes
async function findOwner(chapterSlug: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id, chapter: { slug: chapterSlug }, isActive: true, role: "OWNER" },
    include: { chapter: true },
  });
  return membership && { user: session.user, chapter: membership.chapter };
}

// POST: start connecting the chapter's Stripe account, or carry on
export async function POST(_request: NextRequest, { params }: Context) {
  const off = onlineDuesOffResponse();
  if (off) return off;

  const { chapterSlug } = await params;
  const owner = await findOwner(chapterSlug);
  if (!owner) {
    return NextResponse.json({ error: "Only the chapter's owner can connect Stripe" }, { status: 403 });
  }
  try {
    const accountId = await ensureStripeAccount(owner.chapter, owner.user);
    return NextResponse.json({ url: await createSetupLink(accountId, chapterSlug) });
  } catch (error) {
    console.error("Could not start Stripe setup:", error);
    return NextResponse.json({ error: "Stripe didn't answer. Please try again in a minute." }, { status: 502 });
  }
}

// GET: Stripe sends the owner here when a setup link has run out
export async function GET(_request: NextRequest, { params }: Context) {
  const { chapterSlug } = await params;
  const back = appUrl(`/${chapterSlug}/admin/finance/dues`);
  const owner = onlineDuesOffResponse() ? null : await findOwner(chapterSlug);
  if (!owner?.chapter.stripeConnectAccountId) return NextResponse.redirect(back);
  try {
    return NextResponse.redirect(await createSetupLink(owner.chapter.stripeConnectAccountId, chapterSlug));
  } catch (error) {
    console.error("Could not renew the Stripe setup link:", error);
    return NextResponse.redirect(back);
  }
}
