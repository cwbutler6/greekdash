import { prisma } from "@/lib/db";
import { eventAdminRoute, readBody } from "@/lib/events/admin-route";
import { sendTickets } from "@/lib/events/ticket-email";
import { changeOrder, TicketError } from "@/lib/events/tickets";
import { orderActionSchema } from "@/lib/validations/tickets";

export const PATCH = eventAdminRoute(async ({ request, userId, event, id }) => {
  const change = await readBody(request, orderActionSchema);
  if (change.action === "email") {
    const order = await prisma.eventOrder.findFirst({ where: { id, eventId: event.id } });
    if (!order || order.canceledAt) throw new TicketError("This order was canceled", 409);
    if (!order.buyerEmail) throw new TicketError("This guest has no email address");
    if (!(await sendTickets(id, change.timeZone))) throw new TicketError("The email could not be sent", 502);
    return { emailed: true };
  }
  await changeOrder({ id, eventId: event.id }, change, { userId });
  return { saved: true };
});
