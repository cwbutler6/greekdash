import type { BadgeColor } from "./brand";

export type EventStatus = "UPCOMING" | "ONGOING" | "COMPLETED" | "CANCELED";

/**
 * The status to show. Nothing moves a saved event along when its time comes,
 * so only "canceled" and "completed" are taken from it and the rest from the clock.
 */
export function currentEventStatus(
  event: { status: EventStatus; startDate: Date | string; endDate: Date | string },
  now = new Date()
): EventStatus {
  if (event.status === "CANCELED" || event.status === "COMPLETED") return event.status;
  if (new Date(event.endDate) < now) return "COMPLETED";
  return new Date(event.startDate) <= now ? "ONGOING" : "UPCOMING";
}

export const eventStatusLabels: Record<EventStatus, string> = {
  UPCOMING: "Upcoming",
  ONGOING: "Happening now",
  COMPLETED: "Past",
  CANCELED: "Canceled",
};

export const eventStatusBadges: Record<EventStatus, BadgeColor> = {
  UPCOMING: "brand",
  ONGOING: "green",
  COMPLETED: "gray",
  CANCELED: "red",
};

export type RsvpStatus = "GOING" | "MAYBE" | "NOT_GOING";

export const rsvpLabels: Record<RsvpStatus, string> = {
  GOING: "Going",
  MAYBE: "Maybe",
  NOT_GOING: "Not going",
};

export const rsvpBadges: Record<RsvpStatus, BadgeColor> = {
  GOING: "green",
  MAYBE: "yellow",
  NOT_GOING: "red",
};

/** What the boxes on the event form are called */
export const eventFieldLabels = {
  title: "Event Title",
  description: "Description (optional)",
  location: "Location",
  startDate: "Start Date & Time",
  endDate: "End Date & Time",
  capacity: "Capacity (optional)",
  isPublic: "Public Event",
};

export function ticketCount(count: number) {
  return `${count} ${count === 1 ? "ticket" : "tickets"}`;
}
