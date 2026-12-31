import { useRouter } from "expo-router";
import type { EventListItem } from "@shared/api";
import { currentEventStatus, eventStatusLabels } from "@shared/events";
import { eventStart } from "@/lib/dates";
import { replyLabels } from "@/lib/labels";
import { useTheme } from "@/lib/theme";
import { Row } from "./list";
import { Text } from "./text";

export function EventRow({ event }: { event: EventListItem }) {
  const router = useRouter();
  const theme = useTheme();
  const status = currentEventStatus(event);
  // Upcoming and past are clear from the list it is on
  const note =
    status === "CANCELED" || status === "ONGOING"
      ? eventStatusLabels[status]
      : status === "UPCOMING" && event.userRsvp && replyLabels[event.userRsvp.status];
  return (
    <Row
      title={event.title}
      detail={`${eventStart(event.startDate)}\n${event.location}`}
      end={
        note ? (
          <Text variant="small" color={status === "CANCELED" ? theme.destructive : theme.mutedForeground}>
            {note}
          </Text>
        ) : undefined
      }
      onPress={() => router.push({ pathname: "/event/[id]", params: { id: event.id } })}
    />
  );
}
