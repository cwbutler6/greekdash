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
