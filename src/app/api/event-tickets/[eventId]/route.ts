import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { readBody, ticketErrorResponse } from "@/lib/events/admin-route";
import { sendTickets } from "@/lib/events/ticket-email";
import { placeOrder, TicketError } from "@/lib/events/tickets";
import { getClientIP, ticketOrderLimiter } from "@/lib/rate-limit";
import { publicOrderSchema } from "@/lib/validations/tickets";

/** Get tickets from an event's page. Open to people without an account when the event is public. */
export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  try {
    const { eventId } = await params;
    const { buyerName, buyerEmail, items, timeZone, website } = await readBody(request, publicOrderSchema);
    if (website) throw new TicketError("Your order could not be sent");
    if (!ticketOrderLimiter.check(getClientIP(request)).allowed) {
      throw new TicketError("Too many orders from this connection. Wait a few minutes and try again.", 429);
    }

    const user = await getCurrentUser();
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        isPublic: true,
        chapter: {
          select: {
            slug: true,
            memberships: { where: { userId: user?.id ?? "", ...ACTIVE_MEMBER }, select: { userId: true } },
          },
        },
      },
    });
    const memberId = event?.chapter.memberships[0]?.userId ?? null;
    if (!event || !(event.isPublic || memberId)) throw new TicketError("Event not found", 404);

    const order = await placeOrder({ eventId, buyerName, buyerEmail, items, memberId });
    const emailed = await sendTickets(order.id, timeZone);
    return NextResponse.json({ path: `/${event.chapter.slug}/tickets/${order.token}?new=${emailed ? "emailed" : "saved"}` });
  } catch (error) {
    return ticketErrorResponse(error);
  }
}
