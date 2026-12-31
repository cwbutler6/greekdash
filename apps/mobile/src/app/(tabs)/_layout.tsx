import { NativeTabs } from "expo-router/native-tabs";
import { useChapter } from "@/lib/session";
import { fonts, useTheme } from "@/lib/theme";
import { useJoinRequests } from "@/lib/queries";

// The phone's own tab bar, with Apple's symbols on iPhone and Google's on Android
export default function TabsLayout() {
  const theme = useTheme();
  const { isAdmin } = useChapter();
  const waiting = useJoinRequests().data?.pendingMembers.length ?? 0;

  return (
    <NativeTabs
      tintColor={theme.foreground}
      iconColor={{ default: theme.mutedForeground, selected: theme.foreground }}
      labelStyle={{
        default: { fontFamily: fonts.medium, color: theme.mutedForeground },
        selected: { fontFamily: fonts.bold, color: theme.foreground },
      }}
      indicatorColor={theme.secondary}
      badgeBackgroundColor={theme.brand}
      badgeTextColor={theme.brandForeground}
    >
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
        {isAdmin && waiting > 0 && <NativeTabs.Trigger.Badge>{String(waiting)}</NativeTabs.Trigger.Badge>}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="events">
        <NativeTabs.Trigger.Label>Events</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="event" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="dues">
        <NativeTabs.Trigger.Label>Dues</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "banknote", selected: "banknote.fill" }} md="payments" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="members">
        <NativeTabs.Trigger.Label>Members</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "person.2", selected: "person.2.fill" }} md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="more">
        <NativeTabs.Trigger.Label>More</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="ellipsis" md="more_horiz" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
