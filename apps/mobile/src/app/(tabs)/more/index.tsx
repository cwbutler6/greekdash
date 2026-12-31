import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Linking } from "react-native";
import { CONTACT_EMAIL } from "@greekdash/shared/contact";
import { roleLabels } from "@greekdash/shared/roles";
import { List, Row } from "@/components/list";
import { NotificationsRow } from "@/components/notifications-row";
import { Screen, Section } from "@/components/screen";
import { Text } from "@/components/text";
import { SITE_URL } from "@/lib/config";
import { canNotify } from "@/lib/notifications";
import { useChapter, useSession } from "@/lib/session";

export default function More() {
  const router = useRouter();
  const { session, signOut, chooseChapter } = useSession();
  const { user, slug, role, isAdmin, chapter } = useChapter();
  const [leaving, setLeaving] = useState(false);
  const others = session!.memberships.filter((m) => m.role !== "PENDING_MEMBER" && m.chapter.slug !== slug);
  const openPage = (path: string) => () => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`);

  return (
    <Screen>
      <List>
        <Row
          icon="person"
          title={user.name ?? user.email}
          detail={`${roleLabels[role]}, ${chapter.name}`}
          onPress={() => router.push("/profile")}
        />
        <Row icon="folder" title="Files" onPress={() => router.push("/files")} />
        {canNotify && <NotificationsRow />}
        {isAdmin && (
          <Row
            icon="web"
            title="Open the website"
            detail="Set up dues, expenses, invites and settings"
            onPress={openPage(`/${slug}/admin`)}
          />
        )}
      </List>

      {others.length > 0 && (
        <Section title="Your other chapters">
          <List>
            {others.map(({ id, chapter: other }) => (
              <Row
                key={id}
                icon="swap"
                title={other.name}
                onPress={() => {
                  chooseChapter(other.slug);
                  router.navigate("/");
                }}
              />
            ))}
          </List>
        </Section>
      )}

      <Section title="Help and rules">
        <List>
          <Row title="Email support" detail={CONTACT_EMAIL} onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} />
          <Row title="Privacy policy" onPress={openPage("/privacy")} />
          <Row title="Terms" onPress={openPage("/terms")} />
        </List>
      </Section>

      <List>
        <Row
          title={leaving ? "Signing out" : "Sign out"}
          onPress={() => {
            if (leaving) return;
            setLeaving(true);
            void signOut();
          }}
        />
        <Row title="Delete account" danger onPress={() => router.push("/delete-account")} />
      </List>

      <Text variant="small" muted>
        GreekDash is made by Make It A Thing. It is not part of, or endorsed by, any fraternity, sorority, council
        or school.
      </Text>
    </Screen>
  );
}
