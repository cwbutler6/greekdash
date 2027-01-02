import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { Stack, useRouter, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, type ComponentProps } from "react";
import { AppState, Platform, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Archivo_400Regular } from "@expo-google-fonts/archivo/400Regular";
import { Archivo_500Medium } from "@expo-google-fonts/archivo/500Medium";
import { Archivo_600SemiBold } from "@expo-google-fonts/archivo/600SemiBold";
import { Archivo_700Bold } from "@expo-google-fonts/archivo/700Bold";
import { Archivo_800ExtraBold } from "@expo-google-fonts/archivo/800ExtraBold";
import { Problem, Screen } from "@/components/screen";
import { ApiError } from "@/lib/api";
import { screenForPath } from "@greekdash/shared/app-links";
import { SessionProvider, useSession } from "@/lib/session";
import { useHeader, useTheme } from "@/lib/theme";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Trying again helps with a bad connection, not with a refusal
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

// Fresh numbers whenever someone comes back to the app
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Screens />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function Screens() {
  const theme = useTheme();
  const header = useHeader();
  const onPlainScreen = usePlainScreenStatusBar();
  const { status, session, membership, loadError, retry } = useSession();
  // Built into the app on phones, so this only loads them for the browser
  const [fontsReady, fontError] = useFonts(
    Platform.OS === "web" ? { Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold, Archivo_800ExtraBold } : {}
  );
  const ready =
    (fontsReady || !!fontError) && (status === "signed-out" || (status === "signed-in" && (!!session || !!loadError)));

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;
  if (status === "signed-in" && !session) return <ProblemPage error={loadError} onRetry={retry} />;

  const inChapter = !!membership;
  // Readable on the title bar, which has the chapter's color
  const onTitleBar = header.headerTintColor === "#ffffff" ? "light" : "dark";
  const statusBarStyle = session ? onTitleBar : onPlainScreen;
  return (
    <>
      <StatusBar style={statusBarStyle} />
      {inChapter && Platform.OS !== "web" && <OpenFromNotification />}
      <Stack
        screenOptions={{
          ...header,
          statusBarStyle, // An iPhone follows this one
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Protected guard={inChapter}>
          {/* Screen readers read this title on the back button */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Back" }} />
          <Stack.Screen name="event/[id]" options={{ title: "Event" }} />
          <Stack.Screen name="event/form" options={{ presentation: "modal", title: "Event" }} />
          <Stack.Screen name="requests" options={{ title: "Pending Requests" }} />
          <Stack.Screen name="approve" options={{ presentation: "modal", title: "Approve Request" }} />
          <Stack.Screen name="announce" options={{ presentation: "modal", title: "Broadcast" }} />
          <Stack.Screen name="files" options={{ title: "Files" }} />
          <Stack.Screen name="profile" options={{ title: "Your Profile" }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !inChapter}>
          <Stack.Screen name="no-chapter" options={{ headerShown: false, statusBarStyle: onPlainScreen }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="delete-account" options={{ title: "Delete account" }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

/** Goes to the right screen when a notification is tapped, in the chapter it came from. */
function OpenFromNotification() {
  const router = useRouter();
  const { session, chooseChapter } = useSession();
  const response = Notifications.useLastNotificationResponse();
  const path = response?.notification.request.content.data?.path;

  useEffect(() => {
    if (!response) return;
    Notifications.clearLastNotificationResponse();
    const target = screenForPath(path);
    if (!target || !session?.memberships.some(({ chapter }) => chapter.slug === target.slug)) return;
    chooseChapter(target.slug);
    router.navigate(target.screen);
    // Only a new tap should move the person, not a change of chapter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return null;
}

/** Shown in place of a screen that crashed, so one bad screen doesn't close the app. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <ProblemPage error={new Error("This screen stopped working.")} onRetry={retry} />;
}

/** A problem that takes up the whole screen, with no title bar above it. */
function ProblemPage(props: ComponentProps<typeof Problem>) {
  const { top } = useSafeAreaInsets();
  return (
    <Screen>
      <StatusBar style={usePlainScreenStatusBar()} />
      <View style={{ height: top }} />
      <Problem {...props} />
    </Screen>
  );
}

/** Android takes "auto" to mean white icons, so this says which. */
function usePlainScreenStatusBar() {
  return useColorScheme() === "dark" ? "light" : "dark";
}
