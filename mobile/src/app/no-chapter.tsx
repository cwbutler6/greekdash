import { useRouter } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/button";
import { LogoMark } from "@/components/logo";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { usePullToRefresh } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { space } from "@/lib/theme";

/** For someone who can sign in but isn't an approved member anywhere yet. */
export default function NoChapter() {
  const router = useRouter();
  const { session, retry, signOut } = useSession();
  const { top } = useSafeAreaInsets();
  const waitingFor = session?.memberships[0]?.chapter.name;
  const pull = usePullToRefresh({ refetch: async () => retry() });

  return (
    <Screen {...pull}>
      <View style={{ paddingTop: top + space.xl, gap: space.l }}>
        <LogoMark size={64} />
        <Text variant="title" accessibilityRole="header">
          {waitingFor ? "Waiting for approval" : "You aren't in a chapter yet"}
        </Text>
        <Text>
          {waitingFor
            ? `An officer at ${waitingFor} has to approve you. Check back here, or ask them to look at their join requests.`
            : "Ask an officer for your chapter's invite link, or start a chapter at greekdash.com."}
        </Text>
      </View>
      <View style={{ gap: space.m }}>
        <Button label="Check again" onPress={retry} />
        <Button label="Sign out" kind="secondary" onPress={signOut} />
        <Button label="Delete account" kind="plain" onPress={() => router.push("/delete-account")} />
      </View>
    </Screen>
  );
}
