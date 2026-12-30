import { prisma } from "@/lib/db";

/** How an email address is saved: phones like to start it with a capital. */
export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/**
 * Finds the account for an email, whatever capitals either side used. Accounts
 * made before emails were saved in lowercase can still have capitals. If two
 * accounts differ only in capitals, the exact match wins.
 */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const typed = email.trim();
  const exact = await prisma.user.findUnique({ where: { email: typed }, select: { id: true } });
  if (exact) return exact.id;
  const match = await prisma.user.findFirst({
    // equals + insensitive is an ILIKE, where _ and % are wildcards
    where: { email: { equals: typed.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return match?.id ?? null;
}
