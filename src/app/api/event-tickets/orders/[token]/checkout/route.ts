import { NextResponse } from "next/server";
import { ticketErrorResponse } from "@/lib/events/admin-route";
import { openTicketCheckout } from "@/lib/events/ticket-checkout";

/** Opens the page where a buyer pays for their tickets. The secret link says which tickets. */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    return NextResponse.json({ url: await openTicketCheckout(token) });
  } catch (error) {
    return ticketErrorResponse(error);
  }
}
