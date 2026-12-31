import { Stack } from "expo-router";
import { useHeader, useTheme } from "@/lib/theme";

/** Gives a tab the phone's own title bar. */
export function TabStack({ title }: { title: string }) {
  const theme = useTheme();
  const header = useHeader();
  return (
    <Stack
      screenOptions={{
        ...header,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Screen name="index" options={{ title }} />
    </Stack>
  );
}
