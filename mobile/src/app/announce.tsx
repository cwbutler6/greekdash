import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { broadcastSchema } from "@shared/validations/broadcast";
import { Button } from "@/components/button";
import { Choices } from "@/components/choices";
import { Field, FormError, Labeled } from "@/components/field";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { api, ApiError, errorText } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { useChapter } from "@/lib/session";
import { space } from "@/lib/theme";

const audiences = [
  { value: "all", label: "Everyone" },
  { value: "members", label: "Members" },
  { value: "admins", label: "Officers" },
] as const;
type Audience = (typeof audiences)[number]["value"];

export default function Announce() {
  const router = useRouter();
  const { slug } = useChapter();
  const [recipientFilter, setAudience] = useState<Audience>("all");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const send = useMutation({ mutationFn: () => api.announce(slug, { subject, message, recipientFilter }) });
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const parsed = broadcastSchema.safeParse({ subject, message, recipientFilter });
    setProblem(parsed.success ? null : parsed.error.issues[0].message);
    if (!parsed.success) return;
    const to = { all: "everyone in the chapter", members: "every member who isn't an officer", admins: "the officers" };
    const yes = await confirm({
      title: "Send it now?",
      message: `This emails ${to[recipientFilter]}. It can't be taken back.`,
      action: "Send",
      destructive: false,
    });
    if (yes) send.mutate();
  };

  if (send.data) {
    const { sentCount, failedCount } = send.data;
    return (
      <Screen>
        <View style={{ gap: space.s }}>
          <Text variant="title" accessibilityRole="header">
            Sent to {sentCount} {sentCount === 1 ? "person" : "people"}
          </Text>
          {failedCount > 0 && (
            <Text>
              {failedCount} {failedCount === 1 ? "email" : "emails"} could not be sent.
            </Text>
          )}
        </View>
        <Button label="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: space.l }}>
        <Labeled label="Send to">
          <Choices label="Send to" options={[...audiences]} value={recipientFilter} onChange={setAudience} />
        </Labeled>
        <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={100} />
        <Field
          label="Message"
          hint="Goes out by email. Phones with notifications on show the subject."
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={5000}
        />
        <FormError message={problem ?? (send.error instanceof ApiError ? errorText(send.error) : null)} />
        <Button label="Send announcement" busy={send.isPending} onPress={submit} />
      </View>
    </Screen>
  );
}
