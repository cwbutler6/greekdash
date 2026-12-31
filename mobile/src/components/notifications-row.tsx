import { useEffect, useState } from "react";
import { Linking, Switch } from "react-native";
import { errorText } from "@/lib/api";
import { notificationsAreOn, turnOffNotifications, turnOnNotifications } from "@/lib/notifications";
import { useTheme } from "@/lib/theme";
import { Button } from "./button";
import { FormError } from "./field";
import { Row } from "./list";

export function NotificationsRow() {
  const theme = useTheme();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void notificationsAreOn().then(setOn);
  }, []);

  const change = async (next: boolean) => {
    setOn(next); // The switch moves right away, and back if it fails
    setBusy(true);
    setBlocked(false);
    setProblem(null);
    try {
      const allowed = next ? await turnOnNotifications() : (await turnOffNotifications(), true);
      if (!allowed) {
        setOn(false);
        setBlocked(true);
      }
    } catch (error) {
      setOn(!next);
      setProblem(errorText(error));
    }
    setBusy(false);
  };

  return (
    <Row
      icon="bell"
      title="Notifications"
      detail="New events and announcements"
      end={
        <Switch
          value={on}
          disabled={busy}
          onValueChange={change}
          trackColor={{ true: theme.primary, false: theme.border }}
          accessibilityLabel="Notifications"
        />
      }
      below={
        blocked ? (
          <Button kind="secondary" label="Allow them in your phone's settings" onPress={() => Linking.openSettings()} />
        ) : problem ? (
          <FormError message={problem} />
        ) : undefined
      }
    />
  );
}
