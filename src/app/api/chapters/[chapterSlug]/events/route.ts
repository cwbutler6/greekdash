import { after, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { prisma } from "@/lib/db";
import { MembershipRole, Prisma } from "@/generated/prisma";
import { requireChapterAccess, authOptions } from "@/lib/auth";
import { ACTIVE_MEMBER } from "@/lib/chapter-access";
import { createEventSchema } from "@/lib/validations/event";
import { notifyPhones } from "@/lib/push";

// GET handler - get all events for a chapter
export async function GET(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    // In Next.js 15, params is a Promise that needs to be awaited
    const { chapterSlug } = await params;
    
    // Check if authenticated with try/catch to provide better error handling
    let session;
    try {
      session = await getServerSession(authOptions);
      if (!session?.user) {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
      }
    } catch (authError) {
      console.error("Authentication error:", authError);
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    // Get chapter ID from slug
    let chapter;
    try {
      chapter = await prisma.chapter.findFirst({
        where: {
          slug: chapterSlug,
          memberships: { some: { userId: session.user.id, ...ACTIVE_MEMBER } },
        },
        select: { id: true }
      });

      if (!chapter) {
        return NextResponse.json({ error: "Chapter not found or access denied" }, { status: 404 });
      }
    } catch (chapterError) {
      console.error("Chapter lookup error:", chapterError);
      return NextResponse.json({ error: "Failed to find chapter" }, { status: 500 });
    }

    // Parse URL search params
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab');
    const limit = Math.min(Math.max(Number(searchParams.get('limit')) || 50, 1), 100);
    const page = Math.max(Number(searchParams.get('page')) || 1, 1);
    const skip = (page - 1) * limit;

    // An event is upcoming until it ends
    const now = new Date();
    const filters: Prisma.EventWhereInput = {
      chapterId: chapter.id,
      ...(tab === 'upcoming' && { endDate: { gte: now } }),
      ...(tab === 'past' && { endDate: { lt: now } }),
    };

    // Fetch events with pagination in a try/catch block
    let events;
    let totalEvents;
    try {
      // Execute queries in parallel for better performance
      [events, totalEvents] = await Promise.all([
        prisma.event.findMany({
          where: filters,
          include: {
            createdBy: {
              select: {
                id: true,
                name: true,
                image: true,
              },
            },
            rsvps: {
              where: { userId: session.user.id },
              select: { id: true, status: true },
            },
            orders: {
              where: { userId: session.user.id, canceledAt: null },
              select: { token: true, _count: { select: { tickets: true } } },
            },
            _count: {
              select: {
                ticketTypes: true,
                tickets: { where: { canceledAt: null } },
                rsvps: {
                  where: {
                    status: "GOING",
                  },
                },
              },
            },
          },
          orderBy: {
            startDate: tab === 'upcoming' ? 'asc' : 'desc',
          },
          skip,
          take: limit,
        }),
        prisma.event.count({
          where: filters,
        })
      ]);
    } catch (dbError) {
      console.error("Database query error:", dbError);
      return NextResponse.json(
        { error: "Failed to fetch events from database" },
        { status: 500 }
      );
    }

    // Return the successfully fetched events
    return NextResponse.json({
      events: events.map(({ rsvps, orders, ...event }) => ({
        ...event,
        userRsvp: rsvps[0] ?? null,
        userTickets: orders.map(({ token, _count }) => ({ token, count: _count.tickets })),
      })),
      pagination: {
        total: totalEvents,
        pages: Math.ceil(totalEvents / limit),
        page,
        limit,
      },
    });
  } catch (error) {
    // Detailed error logging for uncaught errors
    console.error("Uncaught error in events API:", error);
    
    // Return a more specific error message based on the error type
    const errorMessage = error instanceof Error ? error.message : "Failed to fetch events";
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}

// POST handler - create a new event
export async function POST(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    // In Next.js 15, params is a Promise that needs to be awaited
    const { chapterSlug } = await params;
    
    // Get the authenticated user and validate chapter access
    const { user, membership } = await requireChapterAccess(chapterSlug);
    
    // Check if user has admin or owner role required to create events
    if (membership.role !== MembershipRole.ADMIN && membership.role !== MembershipRole.OWNER) {
      return NextResponse.json(
        { error: "You must be an admin to create events" },
        { status: 403 }
      );
    }

    const parsed = createEventSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    // Get chapter ID from slug
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
      select: { id: true, name: true }
    });

    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    // Create the event
    const event = await prisma.event.create({
      data: {
        ...parsed.data,
        chapterId: chapter.id,
        createdById: user.id,
      },
    });

    // Entering last month's meeting for the records is not news
    if (event.endDate > new Date()) {
      after(() =>
        notifyPhones(chapter.id, ACTIVE_MEMBER, {
          title: chapter.name,
          body: `New event: ${event.title}`,
          path: `/${chapterSlug}/portal/events`,
        }, user.id)
      );
    }

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error("Error creating event:", error);
    return NextResponse.json(
      { error: "Failed to create event" },
      { status: 500 }
    );
  }
}
