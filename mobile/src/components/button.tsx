import { ActivityIndicator, Pressable, type StyleProp, type ViewStyle } from "react-native";
import { radius, space, useTheme } from "@/lib/theme";
import { Text } from "./text";

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "danger" | "plain";
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, kind = "primary", busy = false, disabled = false, style }: ButtonProps) {
  const theme = useTheme();
  const [fill, text] = {
    primary: [theme.primary, theme.primaryForeground],
    secondary: [theme.secondary, theme.foreground],
    danger: ["transparent", theme.destructive],
    plain: ["transparent", theme.foreground],
  }[kind];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        {
          minHeight: 48,
          paddingHorizontal: kind === "plain" ? 0 : space.l,
          paddingVertical: space.m,
          borderRadius: radius,
          borderWidth: kind === "danger" ? 1.5 : 0,
          borderColor: theme.destructive,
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
