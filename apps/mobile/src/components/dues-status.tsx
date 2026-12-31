import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { duesStatusLabels, type DuesStatus } from "@greekdash/shared/dues";
import { fonts, space, useTheme } from "@/lib/theme";
import { Text } from "./text";

/** A dues status as an icon and a word, so it never depends on color alone. Same shapes as on the site. */
export function DuesStatusLabel({ status }: { status: DuesStatus }) {
  const theme = useTheme();
  const color = { PAID: theme.foreground, OVERDUE: theme.destructive, PENDING: theme.mutedForeground, WAIVED: theme.mutedForeground }[status];
  const ring = <Circle cx={10} cy={10} r={7.9} fill="none" stroke={color} strokeWidth={2.2} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs + 2 }}>
      <Svg width={18} height={18} viewBox="0 0 20 20">
        {status === "PAID" && (
          <>
            <Circle cx={10} cy={10} r={9} fill={color} />
            <Path d="M5.8 10.3l2.9 2.9 5.6-6" fill="none" stroke={theme.card} strokeWidth={2.2} />
          </>
        )}
        {status === "OVERDUE" && (
          <>
            <Rect x={1} y={1} width={18} height={18} rx={2} fill={color} />
            <Path d="M10 4.6v6.6M10 13.4v2.3" stroke={theme.card} strokeWidth={2.4} />
          </>
        )}
        {(status === "PENDING" || status === "WAIVED") && ring}
        {status === "WAIVED" && <Path d="M6 10h8" stroke={color} strokeWidth={2.2} />}
      </Svg>
      <Text variant="label" style={{ fontFamily: fonts.bold }} color={color}>
        {duesStatusLabels[status]}
      </Text>
    </View>
  );
}
