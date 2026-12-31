import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ticketErrorResponse } from "@/lib/events/admin-route";
import { settleOrder } from "@/lib/events/ticket-checkout";
import { TicketError } from "@/lib/events/tickets";

/** The buyer gives their tickets back. The secret link is the proof that they are theirs. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const order = await prisma.eventOrder.findUnique({ where: { token }, select: { id: true, eventId: true } });
    if (!order) throw new TicketError("These tickets don't exist any more", 404);
    await settleOrder(order, { action: "cancel", refunded: false }, { system: "GreekDash" });
    return NextResponse.json({ canceled: true });
  } catch (error) {
    return ticketErrorResponse(error);
  }
}
