import { z } from "zod";

const eventFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(100, "Title cannot exceed 100 characters"),
  description: z.string().max(5000, "Description cannot exceed 5000 characters").default(""),
  location: z.string().trim().min(1, "Location is required").max(200, "Location cannot exceed 200 characters"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  // An empty box means no limit
  capacity: z.preprocess((value) => (value === "" ? null : value), z.coerce.number().int().positive().nullable()),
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
  })
  .partial();

export const rsvpSchema = z.object({
  status: z.enum(["GOING", "NOT_GOING", "MAYBE"], {
    required_error: "RSVP status is required",
  }),
});

export type RsvpFormValues = z.infer<typeof rsvpSchema>;
