import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MembershipRole } from "@/generated/prisma";
import { requireChapterAccess } from "@/lib/auth";
import { closeEventCheckouts, closeTicketCheckout } from "@/lib/events/ticket-checkout";
import { TicketError } from "@/lib/events/tickets";
import { updateEventSchema } from "@/lib/validations/event";

// GET handler - get a specific event
export async function GET(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string; eventId: string }> }
) {
  try {
    // In Next.js 15, params is a Promise that needs to be awaited
    const { chapterSlug, eventId } = await params;
    
    // Authenticate user and check chapter access
    const { user } = await requireChapterAccess(chapterSlug);

    // Get chapter ID from slug for validation
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
      select: { id: true }
    });

    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    // Get event details with RSVP count
    const event = await prisma.event.findUnique({
      where: { 
        id: eventId,
        chapterId: chapter.id // Ensure event belongs to this chapter for multi-tenant security
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            image: true,
          },
        },
        _count: {
          select: {
            rsvps: true,
            ticketTypes: true,
            tickets: { where: { canceledAt: null } },
          },
        },
        orders: {
          where: { userId: user.id, canceledAt: null },
          select: { token: true, _count: { select: { tickets: true } } },
        },
        // Include the current user's RSVP status if they have one
        rsvps: {
          where: {
            userId: user.id,
          },
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    // Get the count of attendees by status
    const rsvpCounts = await prisma.eventRSVP.groupBy({
      by: ['status'],
      where: {
        eventId: eventId,
      },
      _count: {
        status: true,
      },
    });

    // Format RSVP counts
    const counts = {
      going: 0,
      notGoing: 0,
      maybe: 0,
    };

    rsvpCounts.forEach((item: { status: string; _count: { status: number } }) => {
      if (item.status === 'GOING') counts.going = item._count.status;
      if (item.status === 'NOT_GOING') counts.notGoing = item._count.status;
      if (item.status === 'MAYBE') counts.maybe = item._count.status;
    });

    // Get the user's RSVP status if they have one
    const userRsvp = event.rsvps.length > 0 ? event.rsvps[0] : null;
    
    // Clean up response data by only keeping what we need
    const eventData = {
      ...event,
      rsvps: undefined, // Exclude rsvps from the response
      orders: undefined,
      userTickets: event.orders.map(({ token, _count }) => ({ token, count: _count.tickets })),
    };

    return NextResponse.json({ 
      event: eventData, 
      rsvpCounts: counts,
      userRsvp,
    });
  } catch (error) {
    console.error("Error fetching event:", error);
    return NextResponse.json(
      { error: "Failed to fetch event" },
      { status: 500 }
    );
  }
}

// PATCH handler - update an event
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string; eventId: string }> }
) {
  try {
    // In Next.js 15, params is a Promise that needs to be awaited
    const { chapterSlug, eventId } = await params;
    
    // Authenticate user and check chapter access with admin privileges
    const { membership } = await requireChapterAccess(chapterSlug);
    
    // Only admin or owner can update events
    if (membership.role !== MembershipRole.ADMIN && membership.role !== MembershipRole.OWNER) {
      return NextResponse.json(
        { error: "You must be an admin to update events" },
        { status: 403 }
      );
    }

    const parsed = updateEventSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }
    const data = parsed.data;

    // Get chapter ID from slug for validation
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
      select: { id: true }
    });

    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    // Check if event exists and belongs to this chapter
    const existingEvent = await prisma.event.findUnique({
      where: {
        id: eventId,
        chapterId: chapter.id
      },
    });

    if (!existingEvent) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    if ((data.endDate ?? existingEvent.endDate) <= (data.startDate ?? existingEvent.startDate)) {
      return NextResponse.json({ error: "The event has to end after it starts" }, { status: 400 });
    }

    const updatedEvent = await prisma.event.update({ where: { id: eventId }, data });
    if (data.status === "CANCELED") await closeEventCheckouts(eventId);

    return NextResponse.json({ event: updatedEvent });
  } catch (error) {
    console.error("Error updating event:", error);
    return NextResponse.json(
      { error: "Failed to update event" },
      { status: 500 }
    );
  }
}

// DELETE handler - delete an event
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string; eventId: string }> }
) {
  try {
    // In Next.js 15, params is a Promise that needs to be awaited
    const { chapterSlug, eventId } = await params;
    
    // Authenticate user and check chapter access with admin privileges
    const { membership } = await requireChapterAccess(chapterSlug);
    
    // Only admin or owner can delete events
    if (membership.role !== MembershipRole.ADMIN && membership.role !== MembershipRole.OWNER) {
      return NextResponse.json(
        { error: "You must be an admin to delete events" },
        { status: 403 }
      );
    }

    // Get chapter ID from slug for validation
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
      select: { id: true }
    });

    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    // Check if event exists and belongs to this chapter
    const existingEvent = await prisma.event.findUnique({
      where: {
        id: eventId,
        chapterId: chapter.id
      },
    });

    if (!existingEvent) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    // Nobody should be able to pay for an event that is gone
    const unpaid = { eventId, paymentStatus: "UNPAID", canceledAt: null, stripeCheckoutSessionId: { not: null } } as const;
    const closedPages: string[] = [];
    for (const { id } of await prisma.eventOrder.findMany({ where: unpaid, select: { id: true } })) {
      closedPages.push((await closeTicketCheckout({ id, eventId })) ?? "");
    }

    // Deleting takes the ticket orders with it, and those say who paid.
    // Holding the event and its orders keeps new orders and payments out until this is decided.
    const deleted = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "EventOrder" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`;
      if ((await tx.eventOrder.count({ where: { eventId, paymentStatus: "PAID" } })) > 0) return false;
      if ((await tx.eventOrder.count({ where: { ...unpaid, stripeCheckoutSessionId: { not: null, notIn: closedPages } } })) > 0) {
        throw new TicketError("Someone is paying for a ticket right now. Try again.", 409);
      }
      await tx.event.delete({ where: { id: eventId } });
      return true;
    });
    if (!deleted) {
      return NextResponse.json(
        { error: "People paid for this event, so it can't be deleted. Cancel it instead, and mark the orders as refunded if you give the money back." },
        { status: 409 }
      );
    }

    return NextResponse.json({ 
      message: "Event deleted successfully" 
    }, { status: 200 });
  } catch (error) {
    if (error instanceof TicketError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Error deleting event:", error);
    return NextResponse.json(
      { error: "Failed to delete event" },
      { status: 500 }
    );
  }
}
