import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(255);

// Names go out in emails to addresses anyone can type in, so they can't carry a link
const personName = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(80, "Names can't be longer than 80 characters")
  .refine((name) => !/[<>]|:\/\/|www\./i.test(name), "Enter a name without links or symbols");

/** The most tickets one order can hold, whatever its ticket types allow */
export const MAX_TICKETS_PER_ORDER = 50;

export const ticketTypeSchema = z.object({
  name: z.string().trim().min(1, "Enter a name for this ticket").max(60, "Use 60 characters or fewer"),
  description: z.string().trim().max(200, "Use 200 characters or fewer").nullable(),
  priceCents: z
    .number({ invalid_type_error: "Enter a price, or 0 for a free ticket" })
    .int()
    .min(0, "Enter a price, or 0 for a free ticket")
    .max(1_000_000, "A ticket can't cost more than $10,000"),
  quantity: z
    .number({ invalid_type_error: "Enter a whole number" })
    .int("Enter a whole number")
    .min(1, "Enter 1 or more, or leave it empty for no limit")
    .max(100_000, "Enter 100,000 or less")
    .nullable(),
  maxPerPerson: z
    .number({ invalid_type_error: "Enter a whole number" })
    .int("Enter a whole number")
    .min(1, "Each person has to be able to get at least 1")
    .max(MAX_TICKETS_PER_ORDER, `Enter ${MAX_TICKETS_PER_ORDER} or less`),
  audience: z.enum(["EVERYONE", "MEMBERS"]),
  isOnSale: z.boolean(),
  salesEndAt: z.coerce.date().nullable(),
});
export type TicketTypeInput = z.infer<typeof ticketTypeSchema>;

const items = z
  .array(
    z.object({
      ticketTypeId: z.string().min(1),
      // One entry per ticket. An empty one becomes "Guest of <buyer>".
      names: z.array(z.union([personName, z.literal("")])).min(1).max(MAX_TICKETS_PER_ORDER),
    })
  )
  .min(1, "Choose at least one ticket")
  .max(20)
  .refine(
    (list) => list.reduce((sum, item) => sum + item.names.length, 0) <= MAX_TICKETS_PER_ORDER,
    `One order can hold ${MAX_TICKETS_PER_ORDER} tickets`
  )
  .refine((list) => new Set(list.map((item) => item.ticketTypeId)).size === list.length, "A ticket type is listed twice");

const timeZone = z.string().max(64).optional();

export const publicOrderSchema = z.object({
  buyerName: personName,
  buyerEmail: email,
  items,
  timeZone,
  website: z.string().optional(), // Hidden field that only robots fill in
});

export const paymentMethods = ["Cash", "Check", "Zelle", "Cash App", "Venmo", "Other"] as const;
const paymentMethod = z.enum(paymentMethods);

export const officerOrderSchema = z.object({
  buyerName: personName,
  buyerEmail: z.union([email, z.literal("")]).optional(),
  items,
  timeZone,
  /** Set when the money has already been handed over */
  paidWith: paymentMethod.nullable(),
  checkIn: z.boolean().default(false),
});

export const orderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("paid"), method: paymentMethod }),
  z.object({ action: z.literal("unpaid") }),
  z.object({ action: z.literal("cancel"), refunded: z.boolean() }),
  z.object({ action: z.literal("refund") }),
  z.object({ action: z.literal("email"), timeZone }),
]);
export type OrderAction = z.infer<typeof orderActionSchema>;
