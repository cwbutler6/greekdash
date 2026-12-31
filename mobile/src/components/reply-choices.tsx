import { View } from "react-native";
import type { RsvpStatus } from "@shared/api";
import { errorText } from "@/lib/api";
import { replyOptions } from "@/lib/labels";
import { useReply } from "@/lib/queries";
import { space } from "@/lib/theme";
import { Choices } from "./choices";
import { FormError } from "./field";

export function ReplyChoices({ eventId, reply }: { eventId: string; reply?: RsvpStatus }) {
  const answer = useReply(eventId);
  return (
    <View style={{ gap: space.s }}>
      <Choices
        label="Are you going?"
        options={replyOptions}
        value={answer.isPending ? answer.variables : reply}
        onChange={(status) => answer.mutate(status)}
        disabled={answer.isPending}
      />
      <FormError message={answer.error && errorText(answer.error)} />
    </View>
  );
}
