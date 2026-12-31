import { NextResponse } from "next/server";
import type { z } from "zod";
import type { Event } from "@/generated/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ACTIVE_ADMIN } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { TicketError } from "@/lib/events/tickets";

type Context = {
  request: Request;
  userId: string;
  event: Event & { chapter: { name: string; slug: string } };
  /** Whatever else is in the address, such as orderId */
  id: string;
};

/** Reads the request body, or throws the first thing wrong with it as a message for the officer */
export async function readBody<T extends z.ZodTypeAny>(request: Request, schema: T): Promise<z.output<T>> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new TicketError(parsed.error.issues[0].message);
  return parsed.data;
}

/** Turns what a ticket route threw into an answer. Unexpected errors are logged and not shown. */
export function ticketErrorResponse(error: unknown) {
  if (error instanceof TicketError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("Ticket request failed:", error);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** A route under /events/[eventId] that only this chapter's active admins can use */
export function eventAdminRoute(handler: (context: Context) => Promise<object>) {
  return async (
    request: Request,
    { params }: { params: Promise<{ chapterSlug: string; eventId: string; id?: string }> }
  ) => {
    try {
      const { chapterSlug, eventId, id = "" } = await params;
      const user = await getCurrentUser();
      if (!user) throw new TicketError("Sign in first", 401);
      const event = await prisma.event.findFirst({
        where: {
          id: eventId,
          chapter: { slug: chapterSlug, memberships: { some: { userId: user.id, ...ACTIVE_ADMIN } } },
        },
        include: { chapter: { select: { name: true, slug: true } } },
      });
      if (!event) throw new TicketError("Event not found, or you are not an admin of this chapter", 404);
      return NextResponse.json(await handler({ request, userId: user.id, event, id }));
    } catch (error) {
      return ticketErrorResponse(error);
    }
  };
}
