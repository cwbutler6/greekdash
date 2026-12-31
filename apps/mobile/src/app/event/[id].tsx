import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { currentEventStatus, ticketCount } from "@greekdash/shared/events";
import * as WebBrowser from "expo-web-browser";
import { Button } from "@/components/button";
import { EventBadges } from "@/components/event-badges";
import { FormError } from "@/components/field";
import { List, Row } from "@/components/list";
import { ReplyChoices } from "@/components/reply-choices";
import { Loaded, Screen, Section } from "@/components/screen";
import { Text } from "@/components/text";
import { api, errorText } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { SITE_URL } from "@/lib/config";
import { eventTime } from "@/lib/dates";
import { useEvent, useEventReplies, usePullToRefresh } from "@/lib/queries";
import { useChapter } from "@/lib/session";
import { space } from "@/lib/theme";

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queries = useQueryClient();
  const { slug, isAdmin } = useChapter();
  const details = useEvent(id);
  const replies = useEventReplies(id);
  const pull = usePullToRefresh(details, replies);

  const setStatus = useMutation({
    mutationFn: (status: "UPCOMING" | "CANCELED") => api.updateEvent(slug, id, { status }),
    onSettled: () => queries.invalidateQueries({ queryKey: [slug, "events"] }),
  });
  const openPage = (path: string) =>
    WebBrowser.openBrowserAsync(`${SITE_URL}${path}`).then(() => details.refetch()); // They may have a ticket now
  const cancelEvent = async () => {
    const yes = await confirm({
      title: "Cancel this event?",
      message: "It stays on the list, marked as canceled. GreekDash doesn't tell members, so send a broadcast too.",
      action: "Cancel event",
      keep: "Keep it",
    });
    if (yes) setStatus.mutate("CANCELED");
  };

  return (
    <Screen {...pull}>
      <Loaded query={details}>
        {({ event, rsvpCounts, userRsvp }) => {
          const status = currentEventStatus(event);
          const isOpen = status === "UPCOMING" || status === "ONGOING";
          const placesLeft = event.capacity === null ? null : Math.max(event.capacity - rsvpCounts.going, 0);
          const hasTickets = event._count.ticketTypes > 0;
          const description = event.description.trim();
          return (
            <>
              <Stack.Screen options={{ title: "Event" }} />
              <View style={{ gap: space.s }}>
                <Text variant="title" accessibilityRole="header">
                  {event.title}
                </Text>
                <Text>{eventTime(event.startDate, event.endDate)}</Text>
                <Text>{event.location}</Text>
                <EventBadges event={{ ...event, userRsvp }} />
              </View>

              {hasTickets && (event.userTickets.length > 0 || isOpen) && (
                <View style={{ gap: space.s }}>
                  {event.userTickets.map(({ token, count }) => (
                    <Button
                      key={token}
                      label={`Show my ${ticketCount(count)}`}
                      onPress={() => openPage(`/${slug}/tickets/${token}`)}
                    />
                  ))}
                  {isOpen && (
                    <Button
                      label={event.userTickets.length > 0 ? "Get more tickets" : "Get tickets"}
                      kind={event.userTickets.length > 0 ? "outline" : "primary"}
                      onPress={() => openPage(`/${slug}/events/${id}`)}
                    />
                  )}
                  <Text variant="small" muted>
                    Tickets open on the website.
                  </Text>
                </View>
              )}

              {isOpen && !hasTickets && (
                <Section title="Are you attending?">
                  <ReplyChoices eventId={id} reply={userRsvp?.status} />
                  {placesLeft !== null && (
                    <Text variant="small" muted>
                      {placesLeft === 0 ? "This event is full." : `${placesLeft} of ${event.capacity} places left.`}
                    </Text>
                  )}
                </Section>
              )}

              {!!description && (
                <Section title="Details">
                  <Text selectable>{description}</Text>
                </Section>
              )}

              <Section
                title={
                  hasTickets
                    ? `${ticketCount(event._count.tickets)} taken`
                    : `${rsvpCounts.going} going, ${rsvpCounts.maybe} maybe`
                }
              >
                {!hasTickets && !!replies.data?.length && (
                  <List>
                    {replies.data.map(({ id: replyId, user }) => (
                      <Row key={replyId} title={user.name ?? "Member"} />
                    ))}
                  </List>
                )}
              </Section>

              {isAdmin && (
                <View style={{ gap: space.m }}>
                  <FormError message={setStatus.error && errorText(setStatus.error)} />
                  <Button
                    label="Edit Event"
                    kind="outline"
                    onPress={() => router.push({ pathname: "/event/form", params: { id } })}
                  />
                  {event.status === "CANCELED" ? (
                    <Button
                      label="Put it back on"
                      kind="outline"
                      busy={setStatus.isPending}
                      onPress={() => setStatus.mutate("UPCOMING")}
                    />
                  ) : (
                    isOpen && (
                      <Button label="Cancel event" kind="danger" busy={setStatus.isPending} onPress={cancelEvent} />
                    )
                  )}
                </View>
              )}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
