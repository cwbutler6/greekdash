import { eventAdminRoute } from "@/lib/events/admin-route";
import { getEventTickets } from "@/lib/events/queries";

/** Everything the Tickets tab and the door page show */
export const GET = eventAdminRoute(({ event }) => getEventTickets(event));
