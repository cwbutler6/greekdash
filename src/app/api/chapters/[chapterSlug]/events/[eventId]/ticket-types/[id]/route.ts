import { listChanges, recordChange } from "@/lib/change-history";
import { prisma } from "@/lib/db";
import { eventAdminRoute, readBody } from "@/lib/events/admin-route";
import { TicketError } from "@/lib/events/tickets";
import { ticketTypeSchema } from "@/lib/validations/tickets";

/** Change a kind of ticket. A new price only counts for tickets ordered from now on. */
export const PATCH = eventAdminRoute(async ({ request, userId, event, id }) => {
  const data = await readBody(request, ticketTypeSchema.partial());
  const ticketType = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "EventTicketType" WHERE "id" = ${id} FOR UPDATE`;
    const before = await tx.eventTicketType.findFirst({ where: { id, eventId: event.id } });
    if (!before) throw new TicketError("This ticket was deleted", 404);
    const after = await tx.eventTicketType.update({ where: { id }, data });
    const changes = listChanges(
      { price: before.priceCents / 100 },
      { price: after.priceCents / 100 },
      { price: ["Price", "money"] }
    );
    if (changes.length > 0) {
      await recordChange(tx, {
        chapterId: event.chapterId,
        actor: { userId },
        action: "ticket.price_changed",
        recordId: id,
        summary: `Changed the price of "${after.name}" for ${event.title}`,
        changes,
      });
    }
    return after;
  });
  return { ticketType };
});

export const DELETE = eventAdminRoute(async ({ event, id }) => {
  // Holds the event like an order does, so a ticket ordered at the same moment is never deleted with its type
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${event.id} FOR UPDATE`;
    const type = await tx.eventTicketType.findFirst({
      where: { id, eventId: event.id },
      select: { _count: { select: { tickets: true } } },
    });
    if (!type) throw new TicketError("This ticket was already deleted", 404);
    if (type._count.tickets > 0) {
      throw new TicketError("People already have this ticket, so it can't be deleted. Take it off sale instead.", 409);
    }
    await tx.eventTicketType.delete({ where: { id } });
  });
  return { deleted: true };
});
