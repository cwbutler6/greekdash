import type { EventStatus } from "@/generated/prisma";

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

export const eventStatusColors: Record<EventStatus, string> = {
  UPCOMING: "bg-secondary text-secondary-foreground",
  ONGOING: "bg-green-100 text-green-800",
  COMPLETED: "bg-gray-100 text-gray-800",
  CANCELED: "bg-red-100 text-red-800",
};
