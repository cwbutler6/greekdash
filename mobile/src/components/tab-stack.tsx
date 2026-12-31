import { Stack } from "expo-router";
import { fonts, useTheme } from "@/lib/theme";

/** Gives a tab the phone's own title bar. */
export function TabStack({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTintColor: theme.foreground,
        headerStyle: { backgroundColor: theme.background },
        headerTitleStyle: { fontFamily: fonts.bold },
        headerLargeTitleStyle: { fontFamily: fonts.heavy },
        headerLargeTitle: true,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Screen name="index" options={{ title }} />
    </Stack>
  );
}
