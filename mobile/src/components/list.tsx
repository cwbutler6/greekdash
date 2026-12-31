import { Children, Fragment, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { radius, space, useTheme } from "@/lib/theme";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";

/** Rows on one white sheet, with a thin line between them. */
export function List({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const rows = Children.toArray(children);
  return (
    <View style={{ backgroundColor: theme.card, borderRadius: radius, overflow: "hidden" }}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <View style={{ height: StyleSheet.hairlineWidth, marginLeft: space.l, backgroundColor: theme.border }} />
          )}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

interface RowProps {
  title: string;
  detail?: string | null;
  icon?: IconName;
  /** Sits at the right end: an amount, a status, a switch */
  end?: ReactNode;
  /** Goes under the text, across the row */
  below?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  /** What a tap does, for screen readers, when the title doesn't say */
  hint?: string;
}

export function Row({ title, detail, icon, end, below, onPress, danger, hint }: RowProps) {
  const theme = useTheme();
  const content = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        {icon && <Icon name={icon} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="strong" color={danger ? theme.destructive : undefined}>
            {title}
          </Text>
          {!!detail && (
            <Text variant="small" muted>
              {detail}
            </Text>
          )}
        </View>
        {end}
        {onPress && !end && !danger && <Icon name="next" size={14} color={theme.input} />}
      </View>
      {below}
    </>
  );
  const style = { minHeight: 52, paddingHorizontal: space.l, paddingVertical: space.m, gap: space.m, justifyContent: "center" } as const;

  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      style={({ pressed }) => [style, pressed && { backgroundColor: theme.muted }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}
