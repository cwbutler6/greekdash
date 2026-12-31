import type { EventStatus } from "@shared/events";

// Shared with the phone app. Make changes in /shared.
export { currentEventStatus, eventStatusLabels } from "@shared/events";

export const eventStatusColors: Record<EventStatus, string> = {
  UPCOMING: "bg-secondary text-secondary-foreground",
  ONGOING: "bg-green-100 text-green-800",
  COMPLETED: "bg-gray-100 text-gray-800",
  CANCELED: "bg-red-100 text-red-800",
};
