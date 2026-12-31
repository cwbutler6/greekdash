import { z } from "zod";
import { eventAdminRoute, readBody } from "@/lib/events/admin-route";
import { setCheckedIn } from "@/lib/events/tickets";

/** Check one guest in at the door, or undo it */
export const PATCH = eventAdminRoute(async ({ request, event, id }) => {
  const { checkedIn } = await readBody(request, z.object({ checkedIn: z.boolean() }));
  await setCheckedIn({ id, eventId: event.id }, checkedIn);
  return { checkedIn };
});
