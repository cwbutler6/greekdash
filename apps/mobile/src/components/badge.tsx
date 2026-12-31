import { View } from "react-native";
import { badgeColors, radii, type BadgeColor } from "@greekdash/shared/brand";
import { fonts, space } from "@/lib/theme";
import { Text } from "./text";

/** A small label, such as an event's status. The words say it all, so color is never the only clue. */
export function Badge({ label, color = "brand" }: { label: string; color?: BadgeColor }) {
  const { fill, text } = badgeColors[color];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: fill,
        borderRadius: radii.field,
        paddingHorizontal: space.s,
        paddingVertical: 3,
      }}
    >
      <Text color={text} style={{ fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 }}>
        {label}
      </Text>
    </View>
  );
}
