import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";

const EXPO_PUSH_API = "https://exp.host/--/api/v2/push";
const MAX_MESSAGES = 100; // Expo's limit for one request
const MAX_RECEIPTS = 300;

/** Expo gives each phone that has the app an address like ExponentPushToken[...] */
export function isPushToken(value: unknown): value is string {
  return typeof value === "string" && /^Expo(nent)?PushToken\[[\w-]{10,100}\]$/.test(value);
}

type ExpoResult = { status: "ok"; id?: string } | { status: "error"; message?: string; details?: { error?: string } };

async function callExpo<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${EXPO_PUSH_API}/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      // Only needed when "enhanced security for push notifications" is on at expo.dev
      ...(process.env.EXPO_ACCESS_TOKEN && { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Expo answered ${response.status}`);
  return (await response.json()).data as T;
}

const chunks = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

const appIsGone = (result?: ExpoResult) =>
  result?.status === "error" && result.details?.error === "DeviceNotRegistered";

type Device = { id: string; token: string; receiptId: string | null };

/**
 * Apple and Google say whether a phone still has the app some time after a send.
 * So each send first looks up how the one before it went.
 */
async function dropRemovedApps(devices: Device[]): Promise<Device[]> {
  const receiptIds = devices.flatMap(({ receiptId }) => receiptId ?? []);
  const receipts: Record<string, ExpoResult> = {};
  for (const ids of chunks(receiptIds, MAX_RECEIPTS)) {
    try {
      Object.assign(receipts, await callExpo("getReceipts", { ids }));
    } catch (error) {
      console.error("Could not check earlier phone notifications:", error);
    }
  }
  const isGone = ({ receiptId }: Device) => !!receiptId && appIsGone(receipts[receiptId]);
  await forgetDevices(devices.filter(isGone));
  return devices.filter((device) => !isGone(device));
}

async function forgetDevices(devices: Device[]) {
  if (devices.length === 0) return;
  await prisma.pushDevice.deleteMany({ where: { id: { in: devices.map(({ id }) => id) } } });
}

interface PhoneNotice {
  title: string;
  /** Shows on lock screens, so leave out amounts and anything private. */
  body: string;
  /** The page on this site it is about, starting with a slash. The app opens the matching screen. */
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
  { title, body, path }: PhoneNotice,
  exceptUserId?: string
): Promise<void> {
  try {
    const devices = await dropRemovedApps(
      await prisma.pushDevice.findMany({
        where: {
          user: { memberships: { some: { ...audience, chapterId } } },
          ...(exceptUserId && { userId: { not: exceptUserId } }),
        },
        select: { id: true, token: true, receiptId: true },
      })
    );

    await Promise.all(
      chunks(devices, MAX_MESSAGES).map(async (group) => {
        try {
          const results = await callExpo<ExpoResult[]>(
            "send",
            group.map(({ token }) => ({
              to: token,
              title,
              body: body.slice(0, 300),
              data: { path },
              sound: "default",
              channelId: "default",
              ttl: 24 * 60 * 60, // A phone that stays off longer than a day misses it
            }))
          );
          await forgetDevices(group.filter((_, i) => appIsGone(results[i])));
          await Promise.all(
            results.map((result, i) =>
              result.status === "ok" && result.id
                ? prisma.pushDevice.updateMany({ where: { id: group[i].id }, data: { receiptId: result.id } })
                : result.status === "error" && !appIsGone(result)
                  ? console.error("Could not send a phone notification:", result.message)
                  : null
            )
          );
        } catch (error) {
          console.error("Could not send phone notifications:", error);
        }
      })
    );
  } catch (error) {
    console.error("Could not send phone notifications:", error);
  }
}
