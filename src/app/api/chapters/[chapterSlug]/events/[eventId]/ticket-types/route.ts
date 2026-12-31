import { prisma } from "@/lib/db";
import { eventAdminRoute, readBody } from "@/lib/events/admin-route";
import { TicketError } from "@/lib/events/tickets";
import { ticketTypeSchema } from "@/lib/validations/tickets";

const MAX_TYPES = 20;

/** Add a kind of ticket. The first one switches the event from RSVPs to tickets. */
export const POST = eventAdminRoute(async ({ request, event }) => {
  const data = await readBody(request, ticketTypeSchema);
  if ((await prisma.eventTicketType.count({ where: { eventId: event.id } })) >= MAX_TYPES) {
    throw new TicketError(`An event can have ${MAX_TYPES} kinds of tickets`);
  }
  return { ticketType: await prisma.eventTicketType.create({ data: { ...data, eventId: event.id } }) };
});
