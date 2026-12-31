import Svg, { Path } from "react-native-svg";
import { logoPaths } from "@shared/brand";
import { useTheme } from "@/lib/theme";

export function LogoMark({ size = 56 }: { size?: number }) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="GreekDash" accessibilityRole="image">
      <Path d={logoPaths.outgoing} fill={theme.primary} />
      <Path d={logoPaths.incoming} fill={theme.brand} />
    </Svg>
  );
}
