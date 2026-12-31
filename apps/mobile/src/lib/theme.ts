import { Platform, useColorScheme } from "react-native";
import { brandColors, radii } from "@greekdash/shared/brand";
import { getContrastTextColor, getLuminance } from "@greekdash/shared/colors";
import { useSession } from "./session";

export type Theme = Record<keyof typeof brandColors.light, string>;

export function useTheme(): Theme {
  return brandColors[useColorScheme() === "dark" ? "dark" : "light"];
}

const named = (iosName: string, fileName: string) => Platform.select({ ios: iosName, default: fileName });

/**
 * Archivo comes in one file per weight, so weights are fonts and never fontWeight.
 * An iPhone knows a font by the name inside it, and Android by its file name.
 */
export const fonts = {
  regular: named("Archivo-Regular", "Archivo_400Regular"),
  medium: named("Archivo-Medium", "Archivo_500Medium"),
  semibold: named("Archivo-SemiBold", "Archivo_600SemiBold"),
  bold: named("Archivo-Bold", "Archivo_700Bold"),
  heavy: named("Archivo-ExtraBold", "Archivo_800ExtraBold"),
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 40 };
/** The site's button shape: square, with one round corner at the bottom left */
export const buttonShape = { borderRadius: 0, borderBottomLeftRadius: radii.button };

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

/** The title bar is the chapter's own color, as on the member site. */
export function useHeader() {
  const { outgoing } = useChapterPieces();
  return {
    headerTintColor: outgoing.text,
    headerStyle: { backgroundColor: outgoing.fill },
    headerTitleStyle: { fontFamily: fonts.bold },
    headerShadowVisible: false,
  };
}
