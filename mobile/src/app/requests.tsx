import { View } from "react-native";
import type { JoinRequest } from "@shared/api";
import { formatDate } from "@shared/format";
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
  const answer = useAnswerJoinRequest();
  const pull = usePullToRefresh(requests);

  const turnDown = async ({ id, user }: JoinRequest) => {
    const yes = await confirm({
      title: `Turn down ${user.name ?? user.email}?`,
      message: "Their request is removed. They can ask again.",
      action: "Turn down",
    });
    if (yes) answer.mutate({ id, approve: false });
  };

  return (
    <Screen {...pull}>
      <FormError message={answer.error && errorText(answer.error)} />
      <Loaded query={requests}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="Nobody is waiting">People who use your chapter&apos;s join link show up here.</Empty>
          ) : (
            <List>
              {list.map((request) => {
                const { id, user, createdAt } = request;
                const busy = answer.isPending && answer.variables.id === id;
                return (
                  <Row
                    key={id}
                    title={user.name ?? user.email ?? "Someone"}
                    detail={`${user.email ?? "No email"}\nAsked ${formatDate(createdAt)}`}
                    below={
                      <View style={{ flexDirection: "row", gap: space.s }}>
                        <Button
                          label="Approve"
                          style={{ flex: 1 }}
                          busy={busy}
                          onPress={() => answer.mutate({ id, approve: true })}
                        />
                        <Button
                          label="Turn down"
                          kind="secondary"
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
