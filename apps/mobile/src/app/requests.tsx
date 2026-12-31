import { View } from "react-native";
import { useRouter } from "expo-router";
import type { JoinRequest } from "@greekdash/shared/api";
import { formatDate } from "@greekdash/shared/format";
import { findListed } from "@greekdash/shared/roster";
import { Button } from "@/components/button";
import { FormError } from "@/components/field";
import { List, Row } from "@/components/list";
import { Empty, Loaded, Screen } from "@/components/screen";
import { errorText } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { useAnswerJoinRequest, useJoinRequests, usePullToRefresh } from "@/lib/queries";
import { space } from "@/lib/theme";

export default function Requests() {
  const requests = useJoinRequests();
  const router = useRouter();
  const answer = useAnswerJoinRequest();
  const pull = usePullToRefresh(requests);

  const turnDown = async ({ id, user }: JoinRequest) => {
    const yes = await confirm({
      title: `Turn down ${user.name ?? user.email}?`,
      message: "Their request is removed. They can ask again.",
      action: "Turn down",
    });
    if (yes) answer.mutate({ memberId: id, action: "reject" });
  };

  return (
    <Screen {...pull}>
      <FormError message={answer.error && errorText(answer.error)} />
      <Loaded query={requests}>
        {({ pendingMembers: list, listed }) =>
          list.length === 0 ? (
            <Empty title="Nobody is waiting">People who use your chapter&apos;s join link show up here.</Empty>
          ) : (
            <List>
              {list.map((request) => {
                const { id, user, createdAt } = request;
                const busy = answer.isPending && answer.variables.memberId === id;
                const match = findListed(listed, user.email);
                return (
                  <Row
                    key={id}
                    title={user.name ?? user.email ?? "Someone"}
                    detail={[
                      user.email ?? "No email",
                      `Asked ${formatDate(createdAt)}`,
                      match && `Already on your list as ${match.name ?? match.contactEmail}`,
                    ]
                      .filter(Boolean)
                      .join("\n")}
                    below={
                      <View style={{ flexDirection: "row", gap: space.s }}>
                        <Button
                          label="Approve"
                          style={{ flex: 1 }}
                          busy={busy}
                          onPress={() =>
                            // Nobody on the list has their email, so the officer has to say
                            listed.length > 0 && !match
                              ? router.push({ pathname: "/approve", params: { id } })
                              : answer.mutate({ memberId: id, action: "approve", rosterUserId: match?.id ?? null })
                          }
                        />
                        <Button
                          label="Turn down"
                          kind="outline"
                          style={{ flex: 1 }}
                          disabled={busy}
                          onPress={() => turnDown(request)}
                        />
                      </View>
                    }
                  />
                );
              })}
            </List>
          )
        }
      </Loaded>
    </Screen>
  );
}
