import { z } from "zod";

/** How many can go. Empty means no limit. */
export const capacitySchema = z
  .number({ invalid_type_error: "Enter a whole number" })
  .int("Enter a whole number")
  .min(1, "Enter 1 or more, or leave it empty for no limit")
  .max(100000, "Enter 100,000 or less, or leave it empty for no limit")
  .nullable();

const eventFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(100, "Title cannot exceed 100 characters"),
  description: z.string().max(5000, "Description cannot exceed 5000 characters").default(""),
  location: z.string().trim().min(1, "Location is required").max(200, "Location cannot exceed 200 characters"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  // An empty box means no limit
  capacity: z.preprocess(
    (value) => (value === "" ? null : typeof value === "string" ? Number(value) : value),
    capacitySchema
  ),
  isPublic: z.boolean().default(true),
});

export const createEventSchema = eventFields
  .extend({ capacity: eventFields.shape.capacity.optional() })
  .refine((event) => event.endDate > event.startDate, "The event has to end after it starts");

export const updateEventSchema = eventFields
  .extend({
    description: z.string().max(5000, "Description cannot exceed 5000 characters"),
    isPublic: z.boolean(),
    status: z.enum(["UPCOMING", "CANCELED"]),
    paymentInstructions: z.string().trim().max(500, "Use 500 characters or fewer").nullable(),
  })
  .partial();

export const rsvpSchema = z.object({
  status: z.enum(["GOING", "NOT_GOING", "MAYBE"], {
    required_error: "RSVP status is required",
  }),
});

export type RsvpFormValues = z.infer<typeof rsvpSchema>;
