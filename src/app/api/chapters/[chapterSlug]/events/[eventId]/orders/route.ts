import { eventAdminRoute, readBody } from "@/lib/events/admin-route";
import { sendTickets } from "@/lib/events/ticket-email";
import { placeOrder } from "@/lib/events/tickets";
import { officerOrderSchema } from "@/lib/validations/tickets";

/** An officer adds a guest, before the event or at the door */
export const POST = eventAdminRoute(async ({ request, userId, event }) => {
  const { buyerName, buyerEmail, items, paidWith, checkIn, timeZone } = await readBody(request, officerOrderSchema);
  const order = await placeOrder({
    eventId: event.id,
    buyerName,
    buyerEmail: buyerEmail || null,
    items,
    officer: { userId, paidWith, checkIn },
  });
  // Somebody already inside doesn't need their ticket
  const emailed = !!buyerEmail && !checkIn && (await sendTickets(order.id, timeZone));
  return { orderId: order.id, emailed };
});
