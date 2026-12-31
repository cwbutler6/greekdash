import { Prisma } from "@/generated/prisma";
import { formatCurrency, formatDay } from "@/lib/utils/format";

/** What a change was about. An action is "area.what", such as "dues.status". */
export const CHANGE_AREAS = {
  dues: "Dues",
  expense: "Expenses",
  budget: "Budgets",
  donation: "Donations",
  ledger: "Other money",
  role: "Roles and access",
} as const;
export type ChangeArea = keyof typeof CHANGE_AREAS;

/** The signed-in person who made a change, or the system that made it by itself */
export type Actor = { userId: string } | { system: "Stripe" | "GreekDash" };

/** One changed value, already written the way an officer should read it */
export type FieldChange = { field: string; from: string | null; to: string | null };

/**
 * Adds one entry to the chapter's change history.
 *
 * Pass the transaction that makes the change, never the plain client: the
 * change and its entry are then saved together or not at all. Errors are thrown
 * on purpose, so money can't change without a trace.
 */
export async function recordChange(
  tx: Prisma.TransactionClient,
  entry: {
    chapterId: string;
    actor: Actor;
    action: `${ChangeArea}.${string}`;
    /** One plain sentence without the actor: "Marked Jordan Lee's Fall Dues ($285.00) as paid" */
    summary: string;
    recordId?: string;
    changes?: FieldChange[];
    note?: string | null;
  }
) {
  const { actor, changes, note, ...rest } = entry;
  let actorId: string | null = null;
  let actorName: string;
  if ("userId" in actor) {
    actorId = actor.userId;
    const user = await tx.user.findUnique({
      where: { id: actor.userId },
      select: { name: true, email: true },
    });
    actorName = personName(user);
  } else {
    actorName = actor.system;
  }
  await tx.changeRecord.create({
    data: { ...rest, actorId, actorName, note: note || null, changes: changes?.length ? changes : undefined },
  });
}

export function personName(user?: { name?: string | null; email?: string | null } | null) {
  return user?.name || user?.email || "Unknown person";
}

const show = {
  money: (value: unknown) => formatCurrency(value as number),
  day: (value: unknown) => formatDay(value as Date),
  /** PENDING_MEMBER becomes "Pending member" */
  choice: (value: unknown) => sentenceCase(String(value)),
  yesNo: (value: unknown) => (value ? "Yes" : "No"),
  text: (value: unknown) => String(value),
};

export function sentenceCase(value: string) {
  const words = value.replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Lists what differs between two versions of a record.
 * `fields` says which columns count, what to call them and how to write them.
 */
export function listChanges<T extends object>(
  before: T,
  after: T,
  fields: { [K in keyof T]?: [label: string, kind: keyof typeof show] }
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const [label, kind] = fields[key]!;
    const write = (value: unknown) => (value === null || value === undefined || value === "" ? null : show[kind](value));
    const from = write(before[key]);
    const to = write(after[key]);
    if (from !== to) changes.push({ field: label, from, to });
  }
  return changes;
}
