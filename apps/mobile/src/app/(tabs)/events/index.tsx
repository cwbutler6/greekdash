import { useRouter } from "expo-router";
import { useState } from "react";
import { Button } from "@/components/button";
import { Choices } from "@/components/choices";
import { EventRow } from "@/components/event-row";
import { List } from "@/components/list";
import { Empty, Loaded, Screen } from "@/components/screen";
import { useEvents, usePullToRefresh } from "@/lib/queries";
import { useChapter } from "@/lib/session";

export default function Events() {
  const router = useRouter();
  const { isAdmin } = useChapter();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const events = useEvents(tab);
  const pull = usePullToRefresh(events);

  return (
    <Screen {...pull}>
      <Choices
        label="Which events"
        options={[
          { value: "upcoming", label: "Upcoming" },
          { value: "past", label: "Past" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Loaded query={events}>
        {(list) =>
          list.length > 0 ? (
            <>
              <List>
                {list.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </List>
              {events.hasNextPage && (
                <Button
                  label="Show more"
                  kind="outline"
                  busy={events.isFetchingNextPage}
                  onPress={() => events.fetchNextPage()}
                />
              )}
            </>
          ) : (
            <Empty title={tab === "upcoming" ? "No upcoming events" : "No past events"}>
              {tab === "past"
                ? undefined
                : isAdmin
                  ? "Create one and your members will see it here."
                  : "Events show up here when an officer adds them."}
            </Empty>
          )
        }
      </Loaded>
      {isAdmin && <Button label="Create Event" onPress={() => router.push("/event/form")} />}
    </Screen>
  );
}
