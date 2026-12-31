import { Alert } from "react-native";

interface Question {
  title: string;
  message?: string;
  /** What the button that goes ahead says */
  action: string;
  keep?: string;
  destructive?: boolean;
}

export function confirm({ title, message, action, keep = "Not now", destructive = true }: Question): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: keep, style: "cancel", onPress: () => resolve(false) },
        { text: action, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    )
  );
}
