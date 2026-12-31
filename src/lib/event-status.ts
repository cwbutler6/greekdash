import type { BadgeColor } from "@greekdash/shared/brand";
import { eventStatusBadges, type EventStatus } from "@greekdash/shared/events";

// Shared with the phone app. Make changes in packages/shared.
export { currentEventStatus, eventStatusLabels } from "@greekdash/shared/events";

export const badgeClasses: Record<BadgeColor, string> = {
  brand: "bg-secondary text-secondary-foreground",
  green: "bg-green-100 text-green-800",
  yellow: "bg-yellow-100 text-yellow-800",
  red: "bg-red-100 text-red-800",
  gray: "bg-gray-100 text-gray-800",
};

export const eventStatusColors: Record<EventStatus, string> = {
  UPCOMING: badgeClasses[eventStatusBadges.UPCOMING],
  ONGOING: badgeClasses[eventStatusBadges.ONGOING],
  COMPLETED: badgeClasses[eventStatusBadges.COMPLETED],
  CANCELED: badgeClasses[eventStatusBadges.CANCELED],
};
