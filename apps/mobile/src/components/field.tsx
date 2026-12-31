import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { radii } from "@greekdash/shared/brand";
import { fonts, space, useTheme } from "@/lib/theme";
import { Text } from "./text";

interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function Field({ label, hint, multiline, style, ...props }: FieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Labeled label={label} hint={hint}>
      <TextInput
        {...props}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={theme.mutedForeground}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          {
            minHeight: multiline ? 120 : 44,
            paddingHorizontal: space.m,
            paddingVertical: space.s,
            borderRadius: radii.field,
            borderWidth: focused ? 2 : 1,
            margin: focused ? 0 : 1, // Keeps the text still when the border grows
            borderColor: focused ? theme.foreground : theme.input,
            backgroundColor: theme.card,
            color: theme.foreground,
            fontFamily: fonts.regular,
            fontSize: 16,
            textAlignVertical: multiline ? "top" : "center",
          },
          style,
        ]}
      />
    </Labeled>
  );
}

export function Labeled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <Text variant="label">{label}</Text>
      {children}
      {hint && (
        <Text variant="small" muted>
          {hint}
        </Text>
      )}
    </View>
  );
}

/** What stopped a form from being sent. Read out loud when it appears. */
export function FormError({ message }: { message?: string | null }) {
  const theme = useTheme();
  return message ? (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" color={theme.destructive}>
      {message}
    </Text>
  ) : null;
}
