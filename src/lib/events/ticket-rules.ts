import type { EventStatus, TicketAudience } from "@/generated/prisma";
import { currentEventStatus } from "@/lib/event-status";
import { formatCurrency } from "@/lib/utils/format";

type SaleEvent = { status: EventStatus; startDate: Date | string; endDate: Date | string };
type SaleType = { isOnSale: boolean; salesEndAt: Date | string | null };

/** Why nobody can get tickets to this event any more, or null if they can */
export function eventClosedReason(event: SaleEvent, now = new Date()): string | null {
  const status = currentEventStatus(event, now);
  if (status === "CANCELED") return "This event was canceled";
  if (status === "COMPLETED") return "This event is over";
  return null;
}

/** Why this ticket can't be ordered from the event page, or null if it can. Seats are counted separately. */
export function saleClosedReason(type: SaleType, now = new Date()): string | null {
  if (!type.isOnSale) return "Not on sale";
  if (type.salesEndAt && new Date(type.salesEndAt) <= now) return "Sales have ended";
  return null;
}

/** Seats left for one ticket type, or null when nothing limits them */
export function seatsLeft(limits: {
  typeQuantity: number | null;
  typeSold: number;
  eventCapacity: number | null;
  eventSold: number;
}): number | null {
  const left = [
    limits.typeQuantity === null ? null : limits.typeQuantity - limits.typeSold,
    limits.eventCapacity === null ? null : limits.eventCapacity - limits.eventSold,
  ].filter((seats): seats is number => seats !== null);
  return left.length === 0 ? null : Math.max(0, Math.min(...left));
}

export const audienceLabels: Record<TicketAudience, string> = {
  EVERYONE: "Anyone",
  MEMBERS: "Members only",
};

export function formatCents(cents: number) {
  return formatCurrency(cents / 100);
}

export function formatPrice(cents: number) {
  return cents === 0 ? "Free" : formatCents(cents);
}

export function ticketCount(count: number) {
  return `${count} ${count === 1 ? "ticket" : "tickets"}`;
}

export const DEFAULT_PAYMENT_INSTRUCTIONS = "Pay a chapter officer before the event or at the door.";
