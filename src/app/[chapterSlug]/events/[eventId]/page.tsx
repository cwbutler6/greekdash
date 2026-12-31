import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CalendarDays, MapPin } from 'lucide-react';
import { EventTime } from '@/components/events/event-time';
import { PublicShell } from '@/components/events/public-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { DEFAULT_PAYMENT_INSTRUCTIONS, eventClosedReason, saleClosedReason, seatsLeft, ticketCount } from '@/lib/events/ticket-rules';
import { canPayOnline } from '@/lib/stripe-connect';
import { TicketForm } from './ticket-form';

type PageProps = { params: Promise<{ chapterSlug: string; eventId: string }> };

const getEvent = cache(async (chapterSlug: string, eventId: string) =>
  prisma.event.findFirst({
    where: { id: eventId, chapter: { slug: chapterSlug } },
    include: {
      chapter: { select: { name: true, slug: true, primaryColor: true, stripeConnectAccountId: true, stripeConnectReady: true } },
      ticketTypes: {
        orderBy: { createdAt: 'asc' },
        include: { _count: { select: { tickets: { where: { canceledAt: null } } } } },
      },
    },
  })
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { chapterSlug, eventId } = await params;
  const event = await getEvent(chapterSlug, eventId);
  // A members-only event must not give its title away in a link preview
  if (!event?.isPublic) return { title: 'Event | GreekDash', robots: { index: false } };
  const title = `${event.title} | ${event.chapter.name}`;
  const description = event.description.slice(0, 155) || `An event from ${event.chapter.name}`;
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

export default async function EventPage({ params }: PageProps) {
  const { chapterSlug, eventId } = await params;
  const [event, user] = await Promise.all([getEvent(chapterSlug, eventId), getCurrentUser()]);
  if (!event) notFound();

  const path = `/${chapterSlug}/events/${eventId}`;
  const signInUrl = `/login?callbackUrl=${encodeURIComponent(path)}`;
  const membership = user?.memberships?.find((m) => m.chapterSlug === chapterSlug);
  const isMember = !!membership && membership.role !== 'PENDING_MEMBER';
  if (!event.isPublic && !isMember) {
    if (user) notFound();
    redirect(signInUrl);
  }

  const myOrders = user
    ? await prisma.eventOrder.findMany({
        where: { eventId, userId: user.id, canceledAt: null },
        select: { token: true, _count: { select: { tickets: true } } },
      })
    : [];

  const closed = eventClosedReason(event);
  const eventSold = event.ticketTypes.reduce((sum, type) => sum + type._count.tickets, 0);
  const visibleTypes = event.ticketTypes.filter((type) => type.isOnSale && (type.audience === 'EVERYONE' || isMember));
  const hasMemberTickets = event.ticketTypes.some((type) => type.isOnSale && type.audience === 'MEMBERS');
  const types = visibleTypes.map((type) => {
    const left = seatsLeft({
      typeQuantity: type.quantity,
      typeSold: type._count.tickets,
      eventCapacity: event.capacity,
      eventSold,
    });
    return {
      id: type.id,
      name: type.name,
      description: type.description,
      priceCents: type.priceCents,
      max: Math.min(type.maxPerPerson, left ?? Infinity),
      left,
      closedReason: saleClosedReason(type) ?? (left === 0 ? 'Sold out' : null),
    };
  });

  return (
    <PublicShell chapter={event.chapter}>
      <h1 className="break-words text-3xl font-bold tracking-tight text-gray-900">{event.title}</h1>
      <div className="mt-4 space-y-2 text-gray-700">
        <p className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-5 w-5 shrink-0" />
          <EventTime start={event.startDate.toISOString()} end={event.endDate.toISOString()} />
        </p>
        <p className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0" />
          <span className="min-w-0 break-words">{event.location}</span>
        </p>
      </div>
      {event.description && (
        <p className="mt-6 whitespace-pre-line break-words text-gray-700">{event.description}</p>
      )}

      {myOrders.length > 0 && (
        <Card className="mt-8">
          <CardContent className="space-y-2">
            {myOrders.map((order) => (
              <Link key={order.token} href={`/${chapterSlug}/tickets/${order.token}`} prefetch={false} className="block font-medium underline">
                Show my {ticketCount(order._count.tickets)}
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {closed ? (
        <p className="mt-8 rounded-md border bg-white p-4 font-medium">{closed}</p>
      ) : (
        event.ticketTypes.length > 0 && (
          <Card className="mt-8">
            <CardHeader>
              <CardTitle className="text-xl">Get tickets</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {types.length > 0 ? (
                <TicketForm
                  eventId={event.id}
                  types={types}
                  canPayOnline={canPayOnline(event.chapter)}
                  paymentInstructions={event.paymentInstructions || DEFAULT_PAYMENT_INSTRUCTIONS}
                  buyer={{ name: user?.name ?? '', email: user?.email ?? '' }}
                />
              ) : (
                <p className="text-muted-foreground">
                  {hasMemberTickets ? 'Tickets are for members of this chapter.' : 'No tickets are on sale right now.'}
                </p>
              )}
              {hasMemberTickets && !user && (
                <p className="text-sm text-muted-foreground">
                  Are you a member of this chapter?{' '}
                  <Link href={signInUrl} className="text-foreground underline">
                    Sign in to see member tickets
                  </Link>
                </p>
              )}
            </CardContent>
          </Card>
        )
      )}
    </PublicShell>
  );
}
