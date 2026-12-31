import { Pressable, View } from "react-native";
import { radii } from "@greekdash/shared/brand";
import { space, useTheme } from "@/lib/theme";
import { Text } from "./text";

interface ChoicesProps<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  /** None picked yet when missing */
  value?: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Pick one of a few, side by side. Looks like the site's tabs. */
export function Choices<T extends string>({ label, options, value, onChange, disabled }: ChoicesProps<T>) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: "row", borderRadius: radii.tabs, backgroundColor: theme.muted, padding: 3, gap: 3 }}
    >
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen, disabled }}
            style={{
              flex: 1,
              minHeight: 44,
              paddingHorizontal: space.xs,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radii.field,
              backgroundColor: chosen ? theme.card : "transparent",
              boxShadow: chosen ? "0 1px 3px rgba(0, 0, 0, 0.15)" : undefined,
              opacity: disabled ? 0.6 : 1,
            }}
          >
            <Text variant="label" muted={!chosen} style={{ textAlign: "center" }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
