import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Switch, View } from "react-native";
import type { ChapterEvent } from "@greekdash/shared/api";
import { eventFieldLabels as labels } from "@greekdash/shared/events";
import { createEventSchema } from "@greekdash/shared/validations/event";
import { Button } from "@/components/button";
import { DateField } from "@/components/date-field";
import { Field, FormError } from "@/components/field";
import { List, Row } from "@/components/list";
import { Loaded, Screen } from "@/components/screen";
import { api, ApiError, errorText } from "@/lib/api";
import { useEvent } from "@/lib/queries";
import { useChapter } from "@/lib/session";
import { space, useTheme } from "@/lib/theme";

/** Adds an event, or edits the one in the address. */
export default function EventFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <Screen>
      <Stack.Screen options={{ title: id ? "Edit Event" : "Create Event" }} />
      {id ? <EditEvent id={id} /> : <EventForm />}
    </Screen>
  );
}

function EditEvent({ id }: { id: string }) {
  return <Loaded query={useEvent(id)}>{({ event }) => <EventForm event={event} />}</Loaded>;
}

const HOUR = 60 * 60 * 1000;

function nextWeekAt7pm() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(19, 0, 0, 0);
  return date;
}

function EventForm({ event }: { event?: ChapterEvent }) {
  const router = useRouter();
  const theme = useTheme();
  const queries = useQueryClient();
  const { slug } = useChapter();
  const [title, setTitle] = useState(event?.title ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [startDate, setStartDate] = useState(() => (event ? new Date(event.startDate) : nextWeekAt7pm()));
  const [endDate, setEndDate] = useState(() =>
    event ? new Date(event.endDate) : new Date(nextWeekAt7pm().getTime() + 2 * HOUR)
  );
  const [capacity, setCapacity] = useState(event?.capacity?.toString() ?? "");
  const [isPublic, setIsPublic] = useState(event?.isPublic ?? true);

  // Moving the start keeps the event as long as it was
  const moveStart = (start: Date) => {
    setEndDate(new Date(start.getTime() + Math.max(endDate.getTime() - startDate.getTime(), 0)));
    setStartDate(start);
  };

  const save = useMutation({
    mutationFn: async () => {
      const parsed = createEventSchema.safeParse({
        title, location, description, startDate, endDate, capacity: capacity.trim(), isPublic,
      });
      if (!parsed.success) throw new ApiError(parsed.error.issues[0].message, 400);
      return event ? api.updateEvent(slug, event.id, parsed.data) : api.createEvent(slug, parsed.data);
    },
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: [slug, "events"] });
      router.back();
    },
  });

  return (
    <View style={{ gap: space.l }}>
      <Field label={labels.title} value={title} onChangeText={setTitle} maxLength={100} />
      <Field label={labels.location} value={location} onChangeText={setLocation} maxLength={200} />
      <DateField label={labels.startDate} value={startDate} onChange={moveStart} />
      <DateField label={labels.endDate} value={endDate} onChange={setEndDate} />
      <Field label={labels.description} value={description} onChangeText={setDescription} multiline maxLength={5000} />
      <Field
        label={labels.capacity}
        hint="Leave empty for no limit."
        value={capacity}
        onChangeText={setCapacity}
        keyboardType="number-pad"
      />
      <List>
        <Row
          title={labels.isPublic}
          detail="Shows on your public page. Members always see it."
          end={
            <Switch
              value={isPublic}
              onValueChange={setIsPublic}
              trackColor={{ true: theme.primary, false: theme.border }}
              accessibilityLabel={labels.isPublic}
            />
          }
        />
      </List>
      <FormError message={save.error && errorText(save.error)} />
      <Button label={event ? "Save Changes" : "Create Event"} busy={save.isPending} onPress={() => save.mutate()} />
    </View>
  );
}
