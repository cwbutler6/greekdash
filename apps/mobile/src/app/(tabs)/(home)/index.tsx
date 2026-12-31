import { useRouter } from "expo-router";
import { currentDuesStatus, isOwed, totalOwed } from "@greekdash/shared/dues";
import { formatCurrency, formatDay } from "@greekdash/shared/format";
import { EventRow } from "@/components/event-row";
import { Interlock } from "@/components/interlock";
import { List, Row } from "@/components/list";
import { ReplyChoices } from "@/components/reply-choices";
import { Loading, Problem, Screen, Section } from "@/components/screen";
import { Text } from "@/components/text";
import { eventStart } from "@/lib/dates";
import { useEvents, useJoinRequests, useMyDues, usePullToRefresh } from "@/lib/queries";
import { useChapter } from "@/lib/session";
import { useChapterPieces } from "@/lib/theme";

export default function Home() {
  const router = useRouter();
  const { isAdmin } = useChapter();
  const { outgoing, incoming } = useChapterPieces();
  const events = useEvents("upcoming");
  const dues = useMyDues();
  const requests = useJoinRequests();
  const pull = usePullToRefresh(events, dues, ...(isAdmin ? [requests] : []));

  const error = events.error ?? dues.error;
  if (!events.data || !dues.data) {
    return <Screen {...pull}>{error ? <Problem error={error} onRetry={pull.onRefresh} /> : <Loading />}</Screen>;
  }

  const [next, ...later] = events.data.filter(({ status }) => status !== "CANCELED");
  const owed = totalOwed(dues.data);
  // Dues come newest first, so the last unpaid one is due soonest
  const soonest = dues.data.filter(isOwed).at(-1);
  const dueLine = !soonest
    ? "Nothing to pay right now"
    : `${currentDuesStatus(soonest) === "OVERDUE" ? "Was due" : "Due"} ${formatDay(soonest.dueDate)}`;
  const owedLine = owed > 0 ? formatCurrency(owed) : "Paid up";
  const waiting = requests.data?.pendingMembers.length ?? 0;

  return (
    <Screen {...pull}>
      <Interlock
        top={{
          ...incoming,
          label: next ? `Next event: ${next.title}, ${eventStart(next.startDate)}, ${next.location}` : "No events coming up",
          onPress: () => (next ? router.push({ pathname: "/event/[id]", params: { id: next.id } }) : router.navigate("/events")),
          children: next ? (
            <>
              <Text variant="strong" color={incoming.text}>
                {eventStart(next.startDate)}
              </Text>
              <Text variant="title" color={incoming.text} numberOfLines={3}>
                {next.title}
              </Text>
              <Text color={incoming.text} numberOfLines={2}>
                {next.location}
              </Text>
            </>
          ) : (
            <Text variant="title" color={incoming.text}>
              No events coming up
            </Text>
          ),
        }}
        bottom={{
          ...outgoing,
          label: owed > 0 ? `You owe ${owedLine}. ${dueLine}` : `Dues: ${owedLine}. ${dueLine}`,
          onPress: () => router.navigate("/dues"),
          children: (
            <>
              <Text variant="strong" color={outgoing.text}>
                {owed > 0 ? "You owe" : "Dues"}
              </Text>
              <Text variant="amount" color={outgoing.text} adjustsFontSizeToFit numberOfLines={1}>
                {owedLine}
              </Text>
              <Text color={outgoing.text}>{dueLine}</Text>
            </>
          ),
        }}
      />

      {next && !next.userRsvp && next._count.ticketTypes === 0 && (
        <Section title={`Going to ${next.title}?`}>
          <ReplyChoices eventId={next.id} />
        </Section>
      )}

      {isAdmin && (
        <Section title="For officers">
          <List>
            {waiting > 0 && (
              <Row
                icon="join"
                title={waiting === 1 ? "1 person wants to join" : `${waiting} people want to join`}
                onPress={() => router.push("/requests")}
              />
            )}
            <Row icon="calendar" title="Create Event" onPress={() => router.push("/event/form")} />
            <Row icon="announce" title="Send Broadcast" onPress={() => router.push("/announce")} />
          </List>
        </Section>
      )}

      {later.length > 0 && (
        <Section title="Upcoming Events">
          <List>
            {later.slice(0, 3).map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </List>
        </Section>
      )}
    </Screen>
  );
}
