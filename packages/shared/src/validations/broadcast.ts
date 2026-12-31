import { z } from "zod";

export const broadcastSchema = z.object({
  subject: z.string().trim().min(1, "Subject is required").max(100, "Subject cannot exceed 100 characters"),
  message: z.string().trim().min(1, "Message content is required").max(5000, "Message cannot exceed 5000 characters"),
  recipientFilter: z.enum(["all", "admins", "members"]).default("all"),
});

export type BroadcastFilter = NonNullable<z.input<typeof broadcastSchema>["recipientFilter"]>;

export const recipientOptions: { value: BroadcastFilter; label: string }[] = [
  { value: "all", label: "All Members" },
  { value: "admins", label: "Administrators Only" },
  { value: "members", label: "Regular Members Only" },
];
