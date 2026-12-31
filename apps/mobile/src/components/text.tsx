import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";
import { fonts, useTheme } from "@/lib/theme";

const variants = {
  amount: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.96 },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.72 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.6 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
};

export interface TextProps extends NativeTextProps {
  variant?: keyof typeof variants;
  color?: string;
  muted?: boolean;
}

export function Text({ variant = "body", color, muted, style, ...props }: TextProps) {
  const theme = useTheme();
  return (
    <NativeText
      {...props}
      style={[variants[variant], { color: color ?? (muted ? theme.mutedForeground : theme.foreground) }, style]}
    />
  );
}
