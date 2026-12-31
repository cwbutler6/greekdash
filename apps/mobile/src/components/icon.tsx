import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTheme } from "@/lib/theme";

type Names = Exclude<SymbolViewProps["name"], string>;

// Apple's symbols on iPhone, Google's on Android
const icons = {
  next: { ios: "chevron.right", android: "chevron_right" },
  folder: { ios: "folder.fill", android: "folder" },
  file: { ios: "doc.fill", android: "description" },
  mail: { ios: "envelope", android: "mail" },
  person: { ios: "person.crop.circle.fill", android: "account_circle" },
  bell: { ios: "bell.fill", android: "notifications" },
  swap: { ios: "arrow.left.arrow.right", android: "swap_horiz" },
  announce: { ios: "megaphone.fill", android: "campaign" },
  join: { ios: "person.badge.plus", android: "person_add" },
  calendar: { ios: "calendar.badge.plus", android: "calendar_add_on" },
  web: { ios: "safari.fill", android: "language" },
} satisfies Record<string, Names>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const theme = useTheme();
  const symbol: Names = icons[name];
  return (
    <SymbolView
      name={{ ...symbol, web: symbol.android }}
      size={size}
      tintColor={color ?? theme.foreground}
      accessible={false}
    />
  );
}
