import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { FormError } from "@/components/field";
import { List, Row } from "@/components/list";
import { Loaded, Screen, Section } from "@/components/screen";
import { Text } from "@/components/text";
import { errorText } from "@/lib/api";
import { useAnswerJoinRequest, useJoinRequests } from "@/lib/queries";
import { space } from "@/lib/theme";

/** Asks who on the member list a new person is, so their dues and details aren't there twice. */
export default function Approve() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const requests = useJoinRequests();
  const answer = useAnswerJoinRequest();
  const approve = (rosterUserId: string | null) => {
    if (answer.isPending) return;
    answer.mutate({ memberId: id, action: "approve", rosterUserId }, { onSuccess: () => router.back() });
  };

  return (
    <Screen>
      <Loaded query={requests}>
        {({ pendingMembers, listed }) => {
          const user = pendingMembers.find((request) => request.id === id)?.user;
          return (
            <>
              <View style={{ gap: space.xs }}>
                <Text variant="title" accessibilityRole="header">
                  Is {user?.name ?? "this person"} already on your list?
                </Text>
                <Text muted>Pick them, and the dues and details you added move to their account.</Text>
              </View>
              <FormError message={answer.error && errorText(answer.error)} />
              <List>
                <Row icon="join" title="No, they're new" onPress={() => approve(null)} />
              </List>
              <Section title="People who haven't signed up">
                <List>
                  {listed.map((person) => (
                    <Row
                      key={person.id}
                      title={person.name ?? "No name"}
                      detail={person.contactEmail}
                      onPress={() => approve(person.id)}
                    />
                  ))}
                </List>
              </Section>
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
