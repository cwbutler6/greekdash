import { View } from "react-native";
import type { EventListItem } from "@greekdash/shared/api";
import {
  currentEventStatus,
  eventStatusBadges,
  eventStatusLabels,
  rsvpBadges,
  rsvpLabels,
  ticketCount,
} from "@greekdash/shared/events";
import { space } from "@/lib/theme";
import { Badge } from "./badge";

type BadgeEvent = Pick<EventListItem, "status" | "startDate" | "endDate" | "userTickets" | "_count" | "userRsvp">;

/** An event's status, and what the person answered or how many tickets they have */
export function EventBadges({ event }: { event: BadgeEvent }) {
  const status = currentEventStatus(event);
  const tickets = event.userTickets.reduce((sum, { count }) => sum + count, 0);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>
      <Badge label={eventStatusLabels[status]} color={eventStatusBadges[status]} />
      {tickets > 0 && <Badge label={`You have ${ticketCount(tickets)}`} color={rsvpBadges.GOING} />}
      {event.userRsvp && event._count.ticketTypes === 0 && (
        <Badge label={rsvpLabels[event.userRsvp.status]} color={rsvpBadges[event.userRsvp.status]} />
      )}
    </View>
  );
}
