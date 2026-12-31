import { ActivityIndicator, Pressable, type StyleProp, type ViewStyle } from "react-native";
import { buttonShape, space, useTheme } from "@/lib/theme";
import { Text } from "./text";

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: "primary" | "outline" | "danger" | "plain";
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** What a screen reader says, when the words on the button aren't enough */
  accessibilityLabel?: string;
  /** For a button that opens something under it */
  expanded?: boolean;
}

export function Button({
  label,
  onPress,
  kind = "primary",
  busy = false,
  disabled = false,
  style,
  accessibilityLabel = label,
  expanded,
}: ButtonProps) {
  const theme = useTheme();
  const [fill, text] = {
    primary: [theme.primary, theme.primaryForeground],
    outline: [theme.card, theme.foreground],
    danger: [theme.destructive, theme.card],
    plain: ["transparent", theme.foreground],
  }[kind];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || busy, busy, expanded }}
      style={({ pressed }) => [
        {
          minHeight: 44,
          paddingHorizontal: kind === "plain" ? 0 : space.l,
          paddingVertical: space.s,
          ...(kind !== "plain" && buttonShape),
          borderWidth: kind === "outline" ? 1 : 0,
          borderColor: theme.input,
          backgroundColor: fill,
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={text} />
      ) : (
        <Text variant="strong" color={text} style={{ textAlign: "center" }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
