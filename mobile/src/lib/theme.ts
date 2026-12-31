import { useColorScheme } from "react-native";
import { brandColors } from "@shared/brand";
import { getContrastTextColor, getLuminance } from "@shared/colors";
import { useSession } from "./session";

export type Theme = Record<keyof typeof brandColors.light, string>;

export function useTheme(): Theme {
  return brandColors[useColorScheme() === "dark" ? "dark" : "light"];
}

/** Archivo comes in one file per weight, so weights are fonts and never fontWeight. */
export const fonts = {
  medium: "Archivo_500Medium",
  bold: "Archivo_700Bold",
  heavy: "Archivo_800ExtraBold",
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 40 };
export const radius = 6;

export interface Piece {
  fill: string;
  text: string;
}

/** The two interlocking pieces of the home screen, in the chapter's colors when it has set them. */
export function useChapterPieces(): { outgoing: Piece; incoming: Piece } {
  const theme = useTheme();
  const chapter = useSession().membership?.chapter;
  const piece = (fill: string): Piece => ({
    fill,
    text: getContrastTextColor(fill) === "#FFFFFF" ? "#ffffff" : brandColors.light.foreground,
  });

  const outgoing = chapter?.primaryColor || brandColors.light.primary;
  // The dark theme's background is almost petrol, so the petrol piece goes a step lighter
  const visible =
    theme.background === brandColors.dark.background && getLuminance(outgoing) < 0.04
      ? brandColors.dark.secondary
      : outgoing;
  const second = chapter?.secondaryColor;
  // Many chapters use white or near-white as their second color, which would not show as a piece
  const incoming = !second ? theme.brand : getLuminance(second) > 0.8 ? brandColors.light.secondary : second;
  return { outgoing: piece(visible), incoming: piece(incoming) };
}
