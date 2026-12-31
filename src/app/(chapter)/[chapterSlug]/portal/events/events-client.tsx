'use client';

import { useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, CalendarDays, MapPin, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { EventStatus } from '@/generated/prisma';
import { currentEventStatus, eventStatusColors, eventStatusLabels } from '@/lib/event-status';
import { ticketCount } from '@/lib/events/ticket-rules';
import { EventRsvpForm } from './event-rsvp-form';

interface Event {
  id: string;
  title: string;
  description: string;
  location: string;
  startDate: string;
  endDate: string;
  status: EventStatus;
  capacity: number | null;
  userRsvp: { id: string; status: 'GOING' | 'NOT_GOING' | 'MAYBE' } | null;
  userTickets: { token: string; count: number }[];
  _count: { rsvps: number; tickets: number; ticketTypes: number };
}

type EventTab = 'upcoming' | 'past' | 'all';

const PAGE_SIZE = 10;

const emptyText: Record<EventTab, string> = {
  upcoming: 'No upcoming events',
  past: 'No past events',
  all: 'No events yet',
};

const rsvpBadges = {
  GOING: { label: 'Going', color: 'bg-green-100 text-green-800' },
  MAYBE: { label: 'Maybe', color: 'bg-yellow-100 text-yellow-800' },
  NOT_GOING: { label: 'Not going', color: 'bg-red-100 text-red-800' },
};

function eventTime(event: Event) {
  const start = new Date(event.startDate);
  const end = new Date(event.endDate);
  return start.toDateString() === end.toDateString()
    ? `${format(start, 'PPP')}, ${format(start, 'p')} to ${format(end, 'p')}`
    : `${format(start, 'PPP p')} to ${format(end, 'PPP p')}`;
}

function EventBadges({ event }: { event: Event }) {
  const status = currentEventStatus(event);
  return (
    <div className="flex flex-wrap gap-2">
      <Badge className={eventStatusColors[status]} variant="secondary">
        {eventStatusLabels[status]}
      </Badge>
      {event.userTickets.length > 0 && (
        <Badge className={rsvpBadges.GOING.color} variant="secondary">
          You have {ticketCount(event.userTickets.reduce((sum, { count }) => sum + count, 0))}
        </Badge>
      )}
      {event.userRsvp && event._count.ticketTypes === 0 && (
        <Badge className={rsvpBadges[event.userRsvp.status].color} variant="secondary">
          {rsvpBadges[event.userRsvp.status].label}
        </Badge>
      )}
    </div>
  );
}

function EventFacts({ event }: { event: Event }) {
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <span className="flex items-center">
        <CalendarDays className="mr-1 h-4 w-4 shrink-0" />
        {eventTime(event)}
      </span>
      <span className="flex items-center">
        <MapPin className="mr-1 h-4 w-4 shrink-0" />
        {event.location}
      </span>
      <span className="flex items-center">
        <Users className="mr-1 h-4 w-4 shrink-0" />
        {event._count.ticketTypes > 0 ? event._count.tickets : event._count.rsvps} going{event.capacity ? `, room for ${event.capacity}` : ''}
      </span>
    </div>
  );
}

export default function PortalEventsClient({ chapterSlug }: { chapterSlug: string }) {
  const [tab, setTab] = useState<EventTab>('upcoming');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery<{ events: Event[]; pagination: { pages: number } }>({
    queryKey: ['portal-events', chapterSlug, tab, page],
    queryFn: async () => {
      const response = await fetch(
        `/api/chapters/${chapterSlug}/events?tab=${tab}&page=${page}&limit=${PAGE_SIZE}`
      );
      if (!response.ok) throw new Error('Failed to fetch events');
      return response.json();
    },
  });
  const events = data?.events ?? [];
  const pages = data?.pagination.pages ?? 1;
  const selected = events.find((event) => event.id === selectedId);
  const selectedStatus = selected && currentEventStatus(selected);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Chapter Events</h1>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as EventTab);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
          <TabsTrigger value="past">Past</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10">
            <p>The events could not be loaded.</p>
            <Button variant="outline" className="mt-4" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : events.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10">
            <Calendar className="mb-4 h-12 w-12 text-muted-foreground" />
            <h2 className="text-lg font-medium">{emptyText[tab]}</h2>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {events.map((event) => (
            <Card key={event.id}>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <CardTitle className="text-xl">{event.title}</CardTitle>
                <EventBadges event={event} />
              </CardHeader>
              <CardContent className="space-y-3">
                {event.description && (
                  <CardDescription className="line-clamp-2">{event.description}</CardDescription>
                )}
                <EventFacts event={event} />
                <Button variant="outline" onClick={() => setSelectedId(event.id)}>
                  View Details
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-4">
          <Button variant="outline" onClick={() => setPage(page - 1)} disabled={page <= 1}>
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button variant="outline" onClick={() => setPage(page + 1)} disabled={page >= pages}>
            Next
          </Button>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelectedId(null)}>
        {selected && (
          <DialogContent className="max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle className="px-6 break-words sm:pl-0">{selected.title}</DialogTitle>
            </DialogHeader>
            <EventBadges event={selected} />
            <EventFacts event={selected} />
            {selected.description && <p className="whitespace-pre-line break-words">{selected.description}</p>}
            {selected.userTickets.map(({ token, count }) => (
              <Button key={token} asChild variant="outline">
                <Link href={`/${chapterSlug}/tickets/${token}`} prefetch={false}>
                  Show my {ticketCount(count)}
                </Link>
              </Button>
            ))}
            {selectedStatus !== 'CANCELED' && selectedStatus !== 'COMPLETED' && selected._count.ticketTypes > 0 && (
              <Button asChild>
                <Link href={`/${chapterSlug}/events/${selected.id}`}>
                  {selected.userTickets.length > 0 ? 'Get more tickets' : 'Get tickets'}
                </Link>
              </Button>
            )}
            {selectedStatus !== 'CANCELED' && selectedStatus !== 'COMPLETED' && selected._count.ticketTypes === 0 && (
              <div className="border-t pt-4">
                <h3 className="mb-3 text-sm font-medium">Your RSVP</h3>
                <EventRsvpForm
                  key={selected.id}
                  chapterSlug={chapterSlug}
                  eventId={selected.id}
                  existingRsvp={selected.userRsvp}
                  onSettled={() => queryClient.invalidateQueries({ queryKey: ['portal-events', chapterSlug], refetchType: 'all' })}
                />
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
