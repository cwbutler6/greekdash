import { View, type ViewProps } from "react-native";
import { radii } from "@greekdash/shared/brand";
import { useTheme } from "@/lib/theme";

/** The site's white box: a thin border, slightly round corners and a light shadow. */
export function Card({ style, children }: ViewProps) {
  const theme = useTheme();
  return (
    <View style={{ borderRadius: radii.card, boxShadow: "0 1px 3px rgba(0, 0, 0, 0.1)" }}>
      <View
        style={[
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
            borderWidth: 1,
            borderRadius: radii.card,
            overflow: "hidden", // Keeps a pressed row inside the round corners
          },
          style,
        ]}
      >
        {children}
      </View>
    </View>
  );
}
