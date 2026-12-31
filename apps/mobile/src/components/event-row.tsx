import { useRouter } from "expo-router";
import type { EventListItem } from "@greekdash/shared/api";
import { eventStart } from "@/lib/dates";
import { EventBadges } from "./event-badges";
import { Row } from "./list";

export function EventRow({ event }: { event: EventListItem }) {
  const router = useRouter();
  return (
    <Row
      title={event.title}
      detail={`${eventStart(event.startDate)}\n${event.location}`}
      below={<EventBadges event={event} />}
      onPress={() => router.push({ pathname: "/event/[id]", params: { id: event.id } })}
    />
  );
}
