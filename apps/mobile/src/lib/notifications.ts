import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./api";
import { deleteSecret, readSecret, saveSecret } from "./secrets";

// Set by `eas init`, once the app has a home at expo.dev. Without it a phone can't get an address.
const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;

export const canNotify = Platform.OS !== "web" && !!projectId;

if (canNotify) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function notificationsAreOn(): Promise<boolean> {
  if (!canNotify || !(await readSecret("phone"))) return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks for permission and signs this phone up. Returns false if the person said no. */
export async function turnOnNotifications(): Promise<boolean> {
  if (Platform.OS === "android") {
    // Android only asks for permission once the app has a channel
    await Notifications.setNotificationChannelAsync("default", {
      name: "Chapter news",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  const { data: phone } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.addPhone(phone);
  await saveSecret("phone", phone);
  return true;
}

export async function turnOffNotifications() {
  const phone = await readSecret("phone");
  if (!phone) return;
  // Stops them on the phone itself too, in case the site can't be reached
  await Notifications.unregisterForNotificationsAsync().catch(() => {});
  await api.removePhone(phone);
  await deleteSecret("phone");
}
