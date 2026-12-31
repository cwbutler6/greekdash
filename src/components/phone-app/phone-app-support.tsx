"use client";

import { useEffect } from "react";
import "@/components/phone-app/install-prompt"; // Starts listening before any page needs it
import { useSession } from "next-auth/react";
import { currentSubscription, isInstalled, startServiceWorker, turnOffNotifications } from "@/lib/phone-app";

async function isSignedOut() {
  // useSession also says "unauthenticated" when the phone is offline, so ask
  const response = await fetch("/api/auth/session", { cache: "no-store" });
  return response.ok && !(await response.json())?.user;
}

/** Runs on every page. Gives members the offline screen, and nothing to visitors. */
export function PhoneAppSupport() {
  const { status } = useSession();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    if (status === "authenticated" || (status === "unauthenticated" && isInstalled())) {
      startServiceWorker().catch(() => undefined); // The site works without it
    }
  }, [status]);

  useEffect(() => {
    if (status !== "unauthenticated") return;
    // Their session ran out without a log out, so stop their notifications here too
    void (async () => {
      if ((await currentSubscription()) && (await isSignedOut())) await turnOffNotifications();
    })().catch(() => undefined);
  }, [status]);

  return null;
}
