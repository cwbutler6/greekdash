import { useSyncExternalStore } from "react";

// Chrome and Edge offer installation once, soon after a page loads. Keep the
// offer so the button on the profile page can use it later.
interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallPrompt | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setOffer(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => setOffer(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A function that shows the browser's install question, or null if it has none to show. */
export function useInstallPrompt() {
  const current = useSyncExternalStore(subscribe, () => offer, () => null);
  if (!current) return null;
  return async () => {
    setOffer(null); // Browsers allow each offer to be used once
    await current.prompt();
  };
}
