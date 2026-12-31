import { View } from "react-native";
import { rsvpLabels, type RsvpStatus } from "@greekdash/shared/events";
import { errorText } from "@/lib/api";
import { useReply } from "@/lib/queries";
import { space } from "@/lib/theme";
import { Choices } from "./choices";
import { FormError } from "./field";

const options = (["GOING", "MAYBE", "NOT_GOING"] as const).map((value) => ({ value, label: rsvpLabels[value] }));

export function ReplyChoices({ eventId, reply }: { eventId: string; reply?: RsvpStatus }) {
  const answer = useReply(eventId);
  return (
    <View style={{ gap: space.s }}>
      <Choices
        label="Are you attending?"
        options={options}
        value={answer.isPending ? answer.variables : reply}
        onChange={(status) => answer.mutate(status)}
        disabled={answer.isPending}
      />
      <FormError message={answer.error && errorText(answer.error)} />
    </View>
  );
}
