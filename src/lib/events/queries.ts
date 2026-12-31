import type { Event } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { canPayOnline } from "@/lib/stripe-connect";

/** An event's ticket types and orders, for its officers */
export async function getEventTickets(event: Event) {
  const [chapter, ticketTypes, orders] = await Promise.all([
    prisma.chapter.findUniqueOrThrow({ where: { id: event.chapterId } }),
    prisma.eventTicketType.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { tickets: { where: { canceledAt: null } } } } },
    }),
    prisma.eventOrder.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        token: true,
        buyerName: true,
        buyerEmail: true,
        totalCents: true,
        paymentStatus: true,
        paymentMethod: true,
        paymentNote: true,
        canceledAt: true,
        createdAt: true,
        tickets: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            code: true,
            attendeeName: true,
            canceledAt: true,
            checkedInAt: true,
            ticketType: { select: { name: true } },
          },
        },
      },
    }),
  ]);
  return {
    event: {
      id: event.id,
      title: event.title,
      status: event.status,
      startDate: event.startDate,
      endDate: event.endDate,
      capacity: event.capacity,
      isPublic: event.isPublic,
      paymentInstructions: event.paymentInstructions,
      canPayOnline: canPayOnline(chapter),
    },
    ticketTypes: ticketTypes.map(({ _count, ...type }) => ({ ...type, sold: _count.tickets })),
    orders,
  };
}

type Json<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Json<T[K]> } : T;
/** The same, as the browser gets it: dates are text there */
export type EventTickets = Json<Awaited<ReturnType<typeof getEventTickets>>>;
export type TicketType = EventTickets["ticketTypes"][number];
export type Order = EventTickets["orders"][number];
