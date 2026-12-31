"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  canNotify,
  currentSubscription,
  isApplePhone,
  isInstalled,
  saveSubscription,
  turnOffNotifications,
  turnOnNotifications,
} from "@/lib/phone-app";
import { useInstallPrompt } from "./install-prompt";

type Device = "installed" | "apple" | "android" | "computer";

function thisDevice(): Device {
  if (isInstalled()) return "installed";
  if (isApplePhone()) return "apple";
  return /Android/.test(navigator.userAgent) ? "android" : "computer";
}

function InstallSteps({ device }: { device: Device }) {
  const install = useInstallPrompt();

  if (device === "installed") return <p>You&apos;re using the installed app.</p>;
  if (install) {
    return (
      <>
        <p>Put GreekDash with your other apps. It opens full screen, with no app store.</p>
        <Button onClick={() => install()}>Install GreekDash</Button>
      </>
    );
  }
  if (device === "apple") {
    return (
      <>
        <p>Put GreekDash with your other apps. It opens full screen, with no app store.</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Tap the Share button (a square with an arrow). In Safari it may be behind the ••• button.</li>
          <li>Choose <strong>Add to Home Screen</strong>. You may have to scroll down or tap More.</li>
          <li>If you see <strong>Open as Web App</strong>, leave it on. Then tap <strong>Add</strong>.</li>
          <li>Open GreekDash from your Home Screen and sign in once more.</li>
        </ol>
      </>
    );
  }
  if (device === "android") {
    return (
      <p>
        Open your browser&apos;s menu (⋮) and choose <strong>Install app</strong> or{" "}
        <strong>Add to Home screen</strong>. It opens full screen, with no app store.
      </p>
    );
  }
  return <p>Open this page on your phone to add GreekDash to your Home Screen. No app store needed.</p>;
}

function NotificationSwitch({ publicKey, device }: { publicKey: string; device: Device }) {
  const [isOn, setIsOn] = useState(false);
  const [isBusy, setIsBusy] = useState(true);
  const [isBlocked, setIsBlocked] = useState(false);
  const isSupported = canNotify();

  useEffect(() => {
    void (async () => {
      try {
        setIsBlocked(isSupported && Notification.permission === "denied");
        const subscription = await currentSubscription();
        if (subscription) {
          // Makes sure the server has this device under the person signed in now
          await saveSubscription(subscription);
          setIsOn(true);
        }
      } catch {
        // Shows as off. Turning it on starts fresh.
      } finally {
        setIsBusy(false);
      }
    })();
  }, [isSupported]);

  const change = async (turnOn: boolean) => {
    setIsBusy(true);
    try {
      if (turnOn) {
        // iPhones only allow this question straight after a tap
        const answer = await Notification.requestPermission();
        setIsBlocked(answer === "denied");
        if (answer !== "granted") return;
        await turnOnNotifications(publicKey);
      } else {
        await turnOffNotifications();
      }
      setIsOn(turnOn);
      toast.success(turnOn ? "Notifications are on" : "Notifications are off");
    } catch (error) {
      console.error("Could not change notifications:", error);
      toast.error("Could not change notifications. Check your connection and try again.");
    } finally {
      setIsBusy(false);
    }
  };

  let help = "New events and announcements from your chapters. Admins also hear about join requests and messages.";
  if (!isSupported) {
    help =
      device === "apple"
        ? "On iPhone and iPad, notifications work after you add GreekDash to your Home Screen and open it from there."
        : "This browser can't show notifications.";
  } else if (isBlocked) {
    help = "Notifications are blocked. Allow them for GreekDash in your phone or browser settings, then come back.";
  }

  return (
    <div className="flex items-start justify-between gap-6 border-t pt-6">
      <div className="space-y-1">
        <Label htmlFor="phone-notifications">Notifications on this device</Label>
        <p id="phone-notifications-help" className="text-sm text-muted-foreground">{help}</p>
      </div>
      <Switch
        id="phone-notifications"
        aria-describedby="phone-notifications-help"
        checked={isOn}
        disabled={isBusy || !isSupported || isBlocked}
        onCheckedChange={change}
      />
    </div>
  );
}

/** How to install GreekDash, and the notification switch when the server has keys for it. */
export function PhoneAppCard({ publicKey }: { publicKey: string | null }) {
  // Only the browser knows what it is running on
  const [device, setDevice] = useState<Device | null>(null);
  useEffect(() => setDevice(thisDevice()), []);

  return (
    <section id="phone-app" className="mt-6 min-h-40 scroll-mt-20 space-y-6 rounded-lg border bg-card p-6 shadow-sm">
      <h2 className="text-lg font-medium">GreekDash on your phone</h2>
      {device && (
        <>
          <div className="space-y-4 text-sm">
            <InstallSteps device={device} />
          </div>
          {publicKey && <NotificationSwitch publicKey={publicKey} device={device} />}
        </>
      )}
    </section>
  );
}
