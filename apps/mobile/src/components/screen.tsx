import type { ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { errorText } from "@/lib/api";
import { space, useTheme } from "@/lib/theme";
import { Button } from "./button";
import { Text } from "./text";

interface ScreenProps {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  background?: string;
}

/** A scrolling page. Text boxes on it stay above the keyboard. */
export function Screen({ children, refreshing = false, onRefresh, background }: ScreenProps) {
  const theme = useTheme();
  const page = (
    <ScrollView
      style={{ flex: 1, backgroundColor: background ?? theme.background }}
      contentContainerStyle={{
        padding: space.l,
        paddingBottom: space.xxl,
        gap: space.xl,
        width: "100%",
        maxWidth: 640, // Lines stay readable on a tablet
        alignSelf: "center",
      }}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={
        onRefresh && <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.mutedForeground} />
      }
    >
      {children}
    </ScrollView>
  );
  // An iPhone moves the scroll view by itself. Android needs this.
  return Platform.OS === "android" ? (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {page}
    </KeyboardAvoidingView>
  ) : (
    page
  );
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      {(title || action) && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.m }}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export function Loading() {
  const theme = useTheme();
  return (
    <View style={{ padding: space.xxl, alignItems: "center" }}>
      <ActivityIndicator color={theme.mutedForeground} accessibilityLabel="Loading" />
    </View>
  );
}

export function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View style={{ paddingVertical: space.xl, gap: space.l, alignItems: "flex-start" }}>
      <Text accessibilityRole="alert">{errorText(error)}</Text>
      <Button label="Try again" kind="outline" onPress={onRetry} />
    </View>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ paddingVertical: space.xl, gap: space.xs }}>
      <Text variant="strong">{title}</Text>
      {children && <Text muted>{children}</Text>}
    </View>
  );
}

interface LoadedProps<T> {
  query: { data: T | undefined; error: Error | null; refetch: () => unknown };
  children: (data: T) => ReactNode;
}

/** What a list or page shows while it loads, when it fails, and once it is there. */
export function Loaded<T>({ query: { data, error, refetch }, children }: LoadedProps<T>) {
  if (data !== undefined) return children(data);
  return error ? <Problem error={error} onRetry={refetch} /> : <Loading />;
}
