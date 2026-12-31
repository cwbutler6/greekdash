import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { logoPaths } from "@greekdash/shared/brand";
import { fonts, useTheme } from "@/lib/theme";
import { Text } from "./text";

function LogoMark({ size }: { size: number }) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      <Path d={logoPaths.outgoing} fill={theme.primary} />
      <Path d={logoPaths.incoming} fill={theme.brand} />
    </Svg>
  );
}

/** The mark and the name, with the site's proportions */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="GreekDash"
      style={{ flexDirection: "row", alignItems: "center", gap: size * 0.36 }}
    >
      <LogoMark size={size * 1.33} />
      <Text style={{ fontFamily: fonts.heavy, fontSize: size, lineHeight: size * 1.2, letterSpacing: size * -0.035 }}>
        GreekDash
      </Text>
    </View>
  );
}
