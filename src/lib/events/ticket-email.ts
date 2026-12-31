import { prisma } from "@/lib/db";
import { DEFAULT_PAYMENT_INSTRUCTIONS, formatCents, ticketCount } from "@/lib/events/ticket-rules";
import { canPayOrderOnline } from "@/lib/events/ticket-checkout";
import { sendEmail } from "@/lib/mail";

/** The server runs in UTC, so the time zone comes from the browser of whoever placed the order */
export function eventTimeText(date: Date, timeZone?: string) {
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  };
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timeZone || "America/New_York" }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "America/New_York" }).format(date);
  }
}

/** Emails the buyer a link to their tickets. Returns whether it went out, and never throws: the order is already saved. */
export async function sendTickets(orderId: string, timeZone?: string): Promise<boolean> {
  try {
    const order = await prisma.eventOrder.findUnique({
      where: { id: orderId },
      include: {
        event: true,
        chapter: { select: { name: true, slug: true, stripeConnectAccountId: true, stripeConnectReady: true } },
        _count: { select: { tickets: true } },
      },
    });
    if (!order?.buyerEmail) return false;
    const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
    const { success } = await sendEmail(order.buyerEmail, "eventTickets", {
      name: order.buyerName,
      chapterName: order.chapter.name,
      eventTitle: order.event.title,
      eventTime: eventTimeText(order.event.startDate, timeZone),
      eventLocation: order.event.location,
      ticketCount: ticketCount(order._count.tickets),
      paymentNote:
        order.paymentStatus === "UNPAID"
          ? `You owe ${formatCents(order.totalCents)}. ${canPayOrderOnline(order) ? "You can pay online on your ticket page. Or pay another way: " : ""}${order.event.paymentInstructions || DEFAULT_PAYMENT_INSTRUCTIONS}`
          : "",
      link: `${baseUrl}/${order.chapter.slug}/tickets/${order.token}`,
    });
    return success;
  } catch (error) {
    console.error("Could not email tickets:", error);
    return false;
  }
}
