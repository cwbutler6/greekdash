import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";
import { fonts, useTheme } from "@/lib/theme";

const variants = {
  amount: { fontFamily: fonts.heavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  title: { fontFamily: fonts.heavy, fontSize: 26, lineHeight: 31, letterSpacing: -0.6 },
  heading: { fontFamily: fonts.heavy, fontSize: 19, lineHeight: 24, letterSpacing: -0.3 },
  strong: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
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
