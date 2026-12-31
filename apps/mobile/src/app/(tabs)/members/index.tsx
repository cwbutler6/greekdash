import { useRouter } from "expo-router";
import { useDeferredValue, useEffect, useState } from "react";
import { Linking } from "react-native";
import type { Member } from "@greekdash/shared/api";
import { roleLabels } from "@greekdash/shared/roles";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { Icon } from "@/components/icon";
import { List, Row } from "@/components/list";
import { Empty, Loaded, Screen, Section } from "@/components/screen";
import { Text } from "@/components/text";
import { useJoinRequests, useMembers, usePullToRefresh } from "@/lib/queries";
import { useChapter } from "@/lib/session";

export default function Members() {
  const router = useRouter();
  const { isAdmin } = useChapter();
  const [typed, setTyped] = useState("");
  const search = useSettled(typed.trim());
  const members = useMembers(search);
  const requests = useJoinRequests();
  const pull = usePullToRefresh(members, ...(isAdmin ? [requests] : []));
  const waiting = requests.data?.pendingMembers.length ?? 0;

  return (
    <Screen {...pull}>
      {waiting > 0 && (
        <List>
          <Row
            icon="join"
            title={waiting === 1 ? "1 person wants to join" : `${waiting} people want to join`}
            onPress={() => router.push("/requests")}
          />
        </List>
      )}
      <Field
        label="Find a member"
        hint="Search by name, email, major or line name."
        value={typed}
        onChangeText={setTyped}
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
      />
      <Loaded query={members}>
        {({ pages }) => {
          const list = pages.flatMap((page) => page.members);
          const total = pages[0].pagination.totalCount;
          if (list.length === 0) return <Empty title={`Nobody matches "${search}"`} />;
          return (
            <Section title={total === 1 ? "1 member" : `${total} members`}>
              <List>
                {list.map((member) => (
                  <MemberRow key={member.id} member={member} />
                ))}
              </List>
              {members.hasNextPage && (
                <Button
                  label="Show more"
                  kind="outline"
                  busy={members.isFetchingNextPage}
                  onPress={() => members.fetchNextPage()}
                />
              )}
            </Section>
          );
        }}
      </Loaded>
    </Screen>
  );
}

function MemberRow({ member: { role, user, profile } }: { member: Member }) {
  const about = [profile?.lineName, profile?.major, profile?.gradYear && `Class of ${profile.gradYear}`].filter(Boolean);
  return (
    <Row
      title={user.name ?? user.email ?? "Member"}
      detail={[about.join(", "), user.name && user.email].filter(Boolean).join("\n")}
      end={
        <>
          {role !== "MEMBER" && (
            <Text variant="small" muted>
              {roleLabels[role]}
            </Text>
          )}
          {user.email && <Icon name="mail" />}
        </>
      }
      onPress={user.email ? () => Linking.openURL(`mailto:${user.email}`) : undefined}
      hint="Writes an email"
    />
  );
}

/** What someone typed, once they stop typing for a moment. */
function useSettled(value: string, ms = 300): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return useDeferredValue(settled);
}
