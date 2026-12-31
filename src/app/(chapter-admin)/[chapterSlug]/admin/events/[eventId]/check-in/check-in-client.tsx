'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import Link from 'next/link';
import { ArrowLeft, Check, Loader2, Undo2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { AddGuestDialog } from '@/components/events/add-guest-dialog';
import { PaymentBadge } from '@/components/events/guest-list';
import { MarkPaidDialog } from '@/components/events/mark-paid-dialog';
import { useEventTickets } from '@/components/events/use-event-tickets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { Order } from '@/lib/events/queries';
import { formatCents } from '@/lib/events/ticket-rules';

type Ticket = Order['tickets'][number];

/** Made for a phone at the door: find a name or scan a ticket, then one big button */
export function CheckInClient({ chapterSlug, eventId, scannedCode }: { chapterSlug: string; eventId: string; scannedCode: string }) {
  const { data, error, refetch, send } = useEventTickets(chapterSlug, eventId, { poll: true });
  const [search, setSearch] = useState(scannedCode);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [paying, setPaying] = useState<Order | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  if (!data) {
    return error ? (
      <div className="flex flex-col items-center py-12">
        <p>{error.message}</p>
        <Button variant="outline" className="mt-4" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    ) : (
      <Skeleton className="mx-auto h-64 max-w-xl" />
    );
  }

  const { event, ticketTypes, orders } = data;
  const all = orders.flatMap((order) => order.tickets.map((ticket) => ({ ticket, order })));
  const valid = all.filter(({ order }) => !order.canceledAt);
  const needle = search.trim().toLowerCase();
  const matches = ({ ticket, order }: (typeof all)[number]) =>
    [ticket.attendeeName, order.buyerName, order.buyerEmail ?? '', ticket.code].some((text) => text.toLowerCase().includes(needle));
  // Canceled tickets only show up when someone looks for them, so a scan never says "not found" for one
  const shown = (needle ? all : valid)
    .filter(matches)
    .sort(
      (a, b) =>
        Number(!!a.order.canceledAt) - Number(!!b.order.canceledAt) ||
        Number(!!a.ticket.checkedInAt) - Number(!!b.ticket.checkedInAt) ||
        a.ticket.attendeeName.localeCompare(b.ticket.attendeeName)
    );

  const checkIn = async (ticket: Ticket, checkedIn: boolean) => {
    setSavingId(ticket.id);
    try {
      await send(`/tickets/${ticket.id}`, 'PATCH', { checkedIn });
      if (checkedIn) {
        toast.success(`${ticket.attendeeName} is in`);
        setSearch(''); // Ready for the next person
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save this. Check your connection.');
    }
    setSavingId(null);
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href={`/${chapterSlug}/admin/events/${eventId}`} className="inline-flex items-center gap-1 text-sm underline">
        <ArrowLeft className="h-4 w-4" /> Back to the event
      </Link>
      <div className="flex items-end justify-between gap-4">
        <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight">{event.title}</h1>
        <p className="shrink-0 text-right">
          <span className="text-2xl font-bold tabular-nums">{valid.filter(({ ticket }) => ticket.checkedInAt).length}</span>
          <span className="text-muted-foreground"> of {valid.length} in</span>
        </p>
      </div>
      {event.status === 'CANCELED' && (
        <p className="rounded-md border border-red-300 bg-red-50 p-3 font-medium text-red-900">This event was canceled</p>
      )}

      <div className="flex gap-2">
        <Input
          type="search"
          aria-label="Find a guest"
          placeholder="Name, email or ticket code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button variant="outline" onClick={() => setIsAdding(true)} disabled={ticketTypes.length === 0}>
          <UserPlus className="mr-1 h-4 w-4" /> Walk-in
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        To scan a ticket, point your phone&apos;s camera app at its QR code and open the link.
      </p>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">
          {needle ? 'Nobody on this list matches that' : 'Nobody has a ticket yet'}
        </p>
      ) : (
        <ul className="divide-y rounded-md border bg-card">
          {shown.map(({ ticket, order }) => (
            <li key={ticket.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <p className="break-words text-lg font-semibold leading-tight">{ticket.attendeeName}</p>
                <p className="break-words text-sm text-muted-foreground">
                  {ticket.ticketType.name}
                  {order.buyerName !== ticket.attendeeName && `, ordered by ${order.buyerName}`}
                </p>
                {order.canceledAt ? <Badge variant="destructive">Canceled, not valid</Badge> : <PaymentBadge order={order} />}
              </div>
              {!order.canceledAt &&
                (ticket.checkedInAt ? (
                  <div className="shrink-0 text-right">
                    <p className="flex items-center justify-end gap-1 font-medium text-green-800">
                      <Check className="h-4 w-4" /> In at {format(new Date(ticket.checkedInAt), 'p')}
                    </p>
                    <Button variant="ghost" size="sm" disabled={savingId === ticket.id} onClick={() => checkIn(ticket, false)}>
                      <Undo2 className="mr-1 h-4 w-4" /> Undo
                    </Button>
                  </div>
                ) : (
                  <div className="flex shrink-0 flex-col gap-2">
                    {order.paymentStatus === 'UNPAID' && (
                      <Button variant="outline" onClick={() => setPaying(order)}>
                        Take {formatCents(order.totalCents)}
                      </Button>
                    )}
                    <Button
                      size="lg"
                      disabled={savingId === ticket.id || event.status === 'CANCELED'}
                      onClick={() => checkIn(ticket, true)}
                      aria-label={`Check in ${ticket.attendeeName}`}
                    >
                      {savingId === ticket.id && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                      Check in
                    </Button>
                  </div>
                ))}
            </li>
          ))}
        </ul>
      )}

      {paying && <MarkPaidDialog order={paying} send={send} onClose={() => setPaying(null)} />}
      {isAdding && <AddGuestDialog types={ticketTypes} atDoor send={send} onClose={() => setIsAdding(false)} />}
    </div>
  );
}
