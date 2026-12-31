import { sendNotification, WebPushError } from "web-push";
import { Prisma } from "@/generated/prisma";
import { CONTACT_EMAIL } from "@/lib/contact";
import { prisma } from "@/lib/db";

/** The key browsers need to sign up for notifications, or null when they are not set up. */
export function pushPublicKey(): string | null {
  return (process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY) || null;
}

// The browser tells us where to send its notifications. Only accept the real
// notification services, or anyone could make our server call any address.
const PUSH_HOSTS = [
  /^(fcm|android)\.googleapis\.com$/,
  /^([a-z0-9-]+\.)+push\.apple\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
];

export function isPushAddress(address: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(address);
    return protocol === "https:" && !port && !username && PUSH_HOSTS.some((host) => host.test(hostname));
  } catch {
    return false;
  }
}

interface PhoneNotice {
  title: string;
  /** Shows on lock screens, so leave out amounts and anything private. */
  body: string;
  /** Page to open on tap, starting with a slash. */
  path?: string;
}

/**
 * Sends a notification to the phones of chapter members who turned them on.
 * `audience` must be a filter for active members (see chapter-access.ts).
 * Never throws: what the notice is about has already been saved.
 */
export async function notifyPhones(
  chapterId: string,
  audience: Prisma.MembershipWhereInput,
  { title, body, path = "/login" }: PhoneNotice,
  exceptUserId?: string
): Promise<void> {
  const publicKey = pushPublicKey();
  if (!publicKey) return;

  try {
    const devices = await prisma.pushDevice.findMany({
      where: {
        user: { memberships: { some: { ...audience, chapterId } } },
        ...(exceptUserId && { userId: { not: exceptUserId } }),
      },
    });
    const options = {
      vapidDetails: {
        subject: `mailto:${CONTACT_EMAIL}`,
        publicKey,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
      },
      timeout: 5000,
      TTL: 24 * 60 * 60, // A phone that stays off longer than a day misses it
    };
    const payload = JSON.stringify({ title, body: body.slice(0, 300), path });

    const gone: string[] = [];
    await Promise.all(
      devices.map(async ({ id, endpoint, p256dh, auth }) => {
        try {
          await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, options);
        } catch (error) {
          const status = error instanceof WebPushError ? error.statusCode : undefined;
          // The app was removed or notifications were turned off on the phone
          if (status === 404 || status === 410) gone.push(id);
          else console.error("Could not send a phone notification:", status ?? error);
        }
      })
    );
    if (gone.length > 0) await prisma.pushDevice.deleteMany({ where: { id: { in: gone } } });
  } catch (error) {
    console.error("Could not send phone notifications:", error);
  }
}
