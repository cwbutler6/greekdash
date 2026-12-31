import { signOut } from "next-auth/react";

// Browser-side helpers for the installed app and its notifications.

export function isInstalled(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true // iPhone
  );
}

export function isApplePhone(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // iPads say they are Macs, but no Mac has a touch screen
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

export function canNotify(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function startServiceWorker() {
  return navigator.serviceWorker.register("/sw.js");
}

/** This device's notification sign-up, if it has one. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!canNotify()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

function tellServer(method: "POST" | "DELETE", subscription: PushSubscription) {
  return fetch("/api/push", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription),
    keepalive: true,
  });
}

export async function saveSubscription(subscription: PushSubscription) {
  const response = await tellServer("POST", subscription);
  // Signed-out requests end up at the login page, which also answers "ok"
  if (!response.ok || response.redirected) throw new Error("Could not save this device");
}

/** Call only after the person allowed notifications. */
export async function turnOnNotifications(publicKey: string) {
  await startServiceWorker();
  const { pushManager } = await navigator.serviceWorker.ready;
  // One made with an older key would block a new one
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  try {
    await saveSubscription(subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

/** Stops notifications here and takes any that are showing off the screen. */
export async function turnOffNotifications() {
  const registration = canNotify() ? await navigator.serviceWorker.getRegistration("/") : undefined;
  if (!registration) return;
  for (const shown of await registration.getNotifications()) shown.close();
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  // Stopping it on the phone is what counts. If the server can't be told, it
  // finds out the next time it sends something.
  const [stopped] = await Promise.all([
    subscription.unsubscribe(),
    tellServer("DELETE", subscription).catch(() => null),
  ]);
  if (!stopped) throw new Error("The browser kept notifications on");
}

/** Signs out, and stops this device getting the person's notifications. */
export async function logOut(callbackUrl: string) {
  // Never let a slow connection keep someone signed in
  const giveUp = new Promise((resolve) => setTimeout(resolve, 3000));
  await Promise.race([turnOffNotifications().catch(() => undefined), giveUp]);
  await signOut({ callbackUrl });
}
