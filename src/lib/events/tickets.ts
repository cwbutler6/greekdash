import { randomBytes, randomInt } from "crypto";
import { Prisma, type TicketPaymentStatus } from "@/generated/prisma";
import { recordChange, type Actor } from "@/lib/change-history";
import { prisma } from "@/lib/db";
import { eventClosedReason, formatCents, saleClosedReason, seatsLeft, ticketCount } from "@/lib/events/ticket-rules";

/** Something the person can fix or needs to know. The message is shown to them as it is. */
export class TicketError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// No 0/O, 1/I/L or vowels, so a code can be read out loud and never spells a word
const CODE_ALPHABET = "BCDFGHJKMNPQRSTVWXYZ23456789";

export function newTicketCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

type NewOrder = {
  eventId: string;
  buyerName: string;
  buyerEmail: string | null;
  items: { ticketTypeId: string; names: string[] }[];
  /** The signed-in member getting these tickets */
  memberId?: string | null;
  /** Set when an officer adds the guest. They can go past sale dates and per-person limits, but not past the seats. */
  officer?: { userId: string; paidWith: string | null; checkIn: boolean };
};

/**
 * Saves an order and its tickets, or throws a TicketError.
 * Orders for one event are handled one at a time, so the last seat can't be sold twice.
 */
export async function placeOrder({ eventId, buyerName, buyerEmail, items, memberId = null, officer }: NewOrder) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
    const event = await tx.event.findUnique({ where: { id: eventId }, include: { ticketTypes: true } });
    if (!event) throw new TicketError("This event doesn't exist any more", 404);

    const closed = eventClosedReason(event);
    if (closed && !(officer && event.status !== "CANCELED")) throw new TicketError(closed);

    const sold = await tx.eventTicket.groupBy({
      by: ["ticketTypeId"],
      where: { eventId, canceledAt: null },
      _count: true,
    });
    const soldOf = new Map(sold.map((row) => [row.ticketTypeId, row._count]));
    let eventSold = sold.reduce((sum, row) => sum + row._count, 0);

    const lines = [];
    for (const { ticketTypeId, names } of items) {
      const type = event.ticketTypes.find(({ id }) => id === ticketTypeId);
      if (!type) throw new TicketError("That ticket isn't available any more. Refresh the page and try again.");

      if (!officer) {
        const reason = saleClosedReason(type);
        if (reason) throw new TicketError(`${type.name}: ${reason.toLowerCase()}`);
        if (type.audience === "MEMBERS" && !memberId) {
          throw new TicketError(`${type.name} tickets are for members. Sign in to get one.`, 403);
        }
        const alreadyHas = await tx.eventTicket.count({
          where: {
            ticketTypeId,
            canceledAt: null,
            order: { OR: [{ buyerEmail }, ...(memberId ? [{ userId: memberId }] : [])] },
          },
        });
        if (alreadyHas + names.length > type.maxPerPerson) {
          throw new TicketError(
            alreadyHas > 0
              ? `You already have ${ticketCount(alreadyHas)} of the type "${type.name}". The limit is ${type.maxPerPerson} per person.`
              : `The limit is ${type.maxPerPerson} "${type.name}" per person`
          );
        }
      }

      const left = seatsLeft({
        typeQuantity: type.quantity,
        typeSold: soldOf.get(type.id) ?? 0,
        eventCapacity: event.capacity,
        eventSold,
      });
      if (left !== null && names.length > left) {
        throw new TicketError(left === 0 ? `"${type.name}" is sold out` : `Only ${left} "${type.name}" left`, 409);
      }
      eventSold += names.length;
      lines.push({ type, names });
    }

    const totalCents = lines.reduce((sum, { type, names }) => sum + type.priceCents * names.length, 0);
    const paidWith = totalCents > 0 ? officer?.paidWith : null;
    const now = new Date();
    let isFirst = true;
    const order = await tx.eventOrder.create({
      data: {
        token: randomBytes(24).toString("base64url"),
        buyerName,
        buyerEmail,
        totalCents,
        paymentStatus: totalCents === 0 ? "FREE" : paidWith ? "PAID" : "UNPAID",
        paymentMethod: paidWith,
        paidAt: paidWith ? now : null,
        eventId,
        chapterId: event.chapterId,
        userId: memberId,
        tickets: {
          create: lines.flatMap(({ type, names }) =>
            names.map((name) => {
              const attendeeName = name || (isFirst ? buyerName : `Guest of ${buyerName}`);
              isFirst = false;
              return {
                code: newTicketCode(),
                attendeeName,
                priceCents: type.priceCents,
                eventId,
                ticketTypeId: type.id,
                checkedInAt: officer?.checkIn ? now : null,
              };
            })
          ),
        },
      },
    });

    if (officer && paidWith) {
      await syncOrderLedger(tx, order, event.title);
      await recordChange(tx, {
        chapterId: event.chapterId,
        actor: { userId: officer.userId },
        action: "ticket.paid",
        recordId: order.id,
        summary: `Added ${orderTitle(order, event.title)} as paid`,
        note: `Paid with ${paidWith}`,
      });
    }
    return order;
  });
}

type LedgerOrder = {
  id: string;
  buyerName: string;
  totalCents: number;
  paymentStatus: TicketPaymentStatus;
  paidAt: Date | null;
  chapterId: string;
};

/** "Jordan Lee's order for Spring Gala ($40.00)" */
function orderTitle(order: { buyerName: string; totalCents: number }, eventTitle: string) {
  return `${order.buyerName}'s order for ${eventTitle} (${formatCents(order.totalCents)})`;
}

/** Keeps the ledger row for one order in step with the order itself */
async function syncOrderLedger(tx: Prisma.TransactionClient, order: LedgerOrder, eventTitle: string) {
  if (order.paymentStatus !== "PAID") {
    await tx.transaction.deleteMany({ where: { eventOrderId: order.id } });
    return;
  }
  await tx.transaction.create({
    data: {
      amount: order.totalCents / 100,
      type: "EVENT_TICKET",
      description: `Tickets for ${eventTitle} from ${order.buyerName}`,
      processedAt: order.paidAt,
      chapterId: order.chapterId,
      eventOrderId: order.id,
    },
  });
}

type OrderChange =
  | { action: "paid"; method: string }
  | { action: "unpaid" }
  | { action: "cancel"; refunded: boolean }
  | { action: "refund" };

/**
 * Marks an order paid or unpaid, cancels it, or records money given back.
 * Nothing here moves money: it only records what an officer says happened.
 */
export async function changeOrder(where: { id: string; eventId: string }, change: OrderChange, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    // Hold the row, so two officers can't both act on the old state
    await tx.$queryRaw`SELECT "id" FROM "EventOrder" WHERE "id" = ${where.id} FOR UPDATE`;
    const order = await tx.eventOrder.findFirst({
      where,
      include: { event: { select: { title: true } }, tickets: { select: { checkedInAt: true } } },
    });
    if (!order) throw new TicketError("This order doesn't exist any more", 404);

    const now = new Date();
    const title = orderTitle(order, order.event.title);
    const byBuyer = "system" in actor;
    let data: Prisma.EventOrderUpdateInput;
    let summary: string;
    let action: "ticket.paid" | "ticket.unpaid" | "ticket.canceled" | "ticket.refunded";
    let note: string | undefined;

    switch (change.action) {
      case "paid":
        if (order.canceledAt) throw new TicketError("This order was canceled", 409);
        if (order.paymentStatus !== "UNPAID") throw new TicketError("This order is not waiting for payment", 409);
        data = { paymentStatus: "PAID", paymentMethod: change.method, paidAt: now };
        action = "ticket.paid";
        summary = `Marked ${title} as paid`;
        note = `Paid with ${change.method}`;
        break;
      case "unpaid":
        if (order.canceledAt) throw new TicketError("This order was canceled", 409);
        if (order.paymentStatus !== "PAID") throw new TicketError("This order is not marked as paid", 409);
        data = { paymentStatus: "UNPAID", paymentMethod: null, paidAt: null };
        action = "ticket.unpaid";
        summary = `Marked ${title} as not paid`;
        break;
      case "refund":
        if (order.paymentStatus !== "PAID") throw new TicketError("This order is not marked as paid", 409);
        if (!order.canceledAt) throw new TicketError("Cancel the tickets first", 409);
        data = { paymentStatus: "REFUNDED" };
        action = "ticket.refunded";
        summary = `Marked ${title} as refunded`;
        break;
      case "cancel": {
        if (order.canceledAt) throw new TicketError("This order was already canceled", 409);
        if (order.tickets.some(({ checkedInAt }) => checkedInAt)) {
          throw new TicketError("Someone on this order has already checked in", 409);
        }
        if (byBuyer && order.paymentStatus === "PAID") {
          throw new TicketError("These tickets are paid for. Ask the chapter to cancel them.", 409);
        }
        const refunded = change.refunded && order.paymentStatus === "PAID";
        data = { canceledAt: now, ...(refunded && { paymentStatus: "REFUNDED" }) };
        action = refunded ? "ticket.refunded" : "ticket.canceled";
        summary = byBuyer
          ? `${order.buyerName} canceled their own order for ${order.event.title} (${formatCents(order.totalCents)})`
          : `Canceled ${title}${refunded ? " and marked it as refunded" : ""}`;
        if (!refunded && order.paymentStatus === "PAID") note = "The money was kept";
        break;
      }
    }

    // Asked again as part of the update: a guest can be checked in without holding the order
    if (change.action === "cancel") {
      const { count } = await tx.eventTicket.updateMany({
        where: { orderId: order.id, checkedInAt: null },
        data: { canceledAt: now },
      });
      if (count !== order.tickets.length) throw new TicketError("Someone on this order has already checked in", 409);
    }
    const updated = await tx.eventOrder.update({ where: { id: order.id }, data });
    if (updated.paymentStatus !== order.paymentStatus) await syncOrderLedger(tx, updated, order.event.title);
    if (order.totalCents > 0) {
      await recordChange(tx, { chapterId: order.chapterId, actor, action, recordId: order.id, summary, note });
    }
    return updated;
  });
}

/** Checks one ticket in or out. Two doors scanning the same ticket get one "yes" and one "already in". */
export async function setCheckedIn(where: { id: string; eventId: string }, checkedIn: boolean) {
  const { count } = await prisma.eventTicket.updateMany({
    where: { ...where, canceledAt: null, ...(checkedIn && { checkedInAt: null, event: { status: { not: "CANCELED" } } }) },
    data: { checkedInAt: checkedIn ? new Date() : null },
  });
  if (count === 1) return;
  const ticket = await prisma.eventTicket.findFirst({
    where,
    select: { canceledAt: true, checkedInAt: true, attendeeName: true },
  });
  if (!ticket) throw new TicketError("This ticket is not for this event", 404);
  if (ticket.canceledAt) throw new TicketError("This ticket was canceled", 409);
  if (ticket.checkedInAt) throw new TicketError(`${ticket.attendeeName} is already checked in`, 409);
  throw new TicketError("This event was canceled", 409);
}
