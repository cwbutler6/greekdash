'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Copy, DoorOpen, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AddGuestDialog } from '@/components/events/add-guest-dialog';
import { GuestList } from '@/components/events/guest-list';
import { TicketTypeDialog } from '@/components/events/ticket-type-dialog';
import { useEventTickets } from '@/components/events/use-event-tickets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { EventTickets, TicketType } from '@/lib/events/queries';
import { audienceLabels, DEFAULT_PAYMENT_INSTRUCTIONS, formatCents, formatPrice, saleClosedReason } from '@/lib/events/ticket-rules';
import { toCsv } from '@/lib/utils/csv';

function downloadGuests({ event, orders }: EventTickets) {
  const rows = orders.flatMap((order) =>
    order.tickets.map((ticket) => [
      ticket.attendeeName,
      ticket.ticketType.name,
      order.buyerName,
      order.buyerEmail ?? '',
      order.canceledAt ? 'Canceled' : ticket.checkedInAt ? 'Checked in' : 'Expected',
      { FREE: 'Free', UNPAID: 'Not paid', PAID: 'Paid', REFUNDED: 'Refunded' }[order.paymentStatus],
      order.paymentMethod ?? '',
      ticket.code,
    ])
  );
  const csv = toCsv([['Guest', 'Ticket', 'Ordered by', 'Email', 'Status', 'Payment', 'Paid with', 'Code'], ...rows]);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `guest-list-${event.id}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function TicketsTab({ chapterSlug, eventId, rsvpCount }: { chapterSlug: string; eventId: string; rsvpCount: number }) {
  const { data, error, refetch, send } = useEventTickets(chapterSlug, eventId);
  const [editing, setEditing] = useState<TicketType | 'new' | null>(null);
  const [isAddingGuest, setIsAddingGuest] = useState(false);
  const [search, setSearch] = useState('');

  if (!data) {
    return error ? (
      <div className="flex flex-col items-center py-8">
        <p>{error.message}</p>
        <Button variant="outline" className="mt-4" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    ) : (
      <Skeleton className="h-48 w-full" />
    );
  }

  const { event, ticketTypes, orders } = data;
  const active = orders.filter((order) => !order.canceledAt);
  const tickets = active.flatMap((order) => order.tickets);
  const cents = (list: typeof orders) => list.reduce((sum, order) => sum + order.totalCents, 0);
  const stats = [
    { label: event.capacity ? `Tickets out of ${event.capacity}` : 'Tickets', value: tickets.length },
    { label: 'Checked in', value: tickets.filter((ticket) => ticket.checkedInAt).length },
    { label: 'Collected', value: formatCents(cents(orders.filter((order) => order.paymentStatus === 'PAID'))) },
    { label: 'Still owed', value: formatCents(cents(active.filter((order) => order.paymentStatus === 'UNPAID'))) },
  ];
  const needle = search.trim().toLowerCase();
  const shown = orders.filter((order) =>
    [order.buyerName, order.buyerEmail ?? '', ...order.tickets.flatMap((ticket) => [ticket.attendeeName, ticket.code])].some((text) =>
      text.toLowerCase().includes(needle)
    )
  );

  const copyEventLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${chapterSlug}/events/${eventId}`);
      toast.success('Link copied');
    } catch {
      toast.error('Your browser did not allow copying');
    }
  };

  const remove = async (type: TicketType) => {
    try {
      await send(`/ticket-types/${type.id}`, 'DELETE');
      toast.success('Ticket deleted');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the ticket');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <CardTitle>Ticket types</CardTitle>
            <CardDescription>
              {ticketTypes.length === 0
                ? 'Add a ticket, free or paid, and people sign up for it instead of sending an RSVP. Guests don’t need an account.'
                : event.isPublic
                  ? 'Anyone with the link can sign up. No account needed.'
                  : 'This is a members-only event, so people sign in to get a ticket.'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            {ticketTypes.length > 0 && (
              <Button variant="outline" size="sm" onClick={copyEventLink}>
                <Copy className="mr-2 h-4 w-4" /> Copy sign-up link
              </Button>
            )}
            <Button size="sm" onClick={() => setEditing('new')}>
              <Plus className="mr-2 h-4 w-4" /> Add ticket
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {ticketTypes.length === 0 && rsvpCount > 0 && (
            <p className="rounded-md border border-orange-300 bg-orange-50 p-3 text-sm text-orange-950">
              Members have already answered this event ({rsvpCount}). Their answers stay on the RSVPs tab, but they will each need a ticket too.
            </p>
          )}
          {ticketTypes.length > 0 && (
            <ul className="divide-y rounded-md border">
              {ticketTypes.map((type) => {
                const closed = saleClosedReason(type);
                return (
                  <li key={type.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-1">
                      <p className="flex flex-wrap items-center gap-2 break-words font-medium">
                        {type.name}
                        {type.audience === 'MEMBERS' && <Badge variant="outline">{audienceLabels.MEMBERS}</Badge>}
                        {closed && <Badge variant="outline">{closed}</Badge>}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatPrice(type.priceCents)}, {type.sold}
                        {type.quantity !== null && ` of ${type.quantity}`} taken
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <Button variant="ghost" size="icon" aria-label={`Change ${type.name}`} onClick={() => setEditing(type)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {type.sold === 0 && (
                        <Button variant="ghost" size="icon" aria-label={`Delete ${type.name}`} onClick={() => remove(type)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {ticketTypes.some((type) => type.priceCents > 0) && (
            <PaymentInstructions key={event.paymentInstructions} saved={event.paymentInstructions} canPayOnline={event.canPayOnline} send={send} />
          )}
        </CardContent>
      </Card>

      {ticketTypes.length > 0 && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Guest list</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={`/${chapterSlug}/admin/events/${eventId}/check-in`}>
                  <DoorOpen className="mr-2 h-4 w-4" /> Check in at the door
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setIsAddingGuest(true)}>
                <Plus className="mr-2 h-4 w-4" /> Add guest
              </Button>
              <Button variant="outline" size="sm" disabled={orders.length === 0} onClick={() => downloadGuests(data)}>
                <Download className="mr-2 h-4 w-4" /> Download
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {stats.map(({ label, value }) => (
                <div key={label} className="flex flex-col-reverse rounded-md border p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {orders.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground">No tickets yet. Share the sign-up link or add a guest.</p>
            ) : (
              <>
                <Input
                  type="search"
                  aria-label="Search the guest list"
                  placeholder="Search by name, email or code"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {shown.length > 0 ? (
                  <GuestList chapterSlug={chapterSlug} orders={shown} send={send} />
                ) : (
                  <p className="py-6 text-center text-muted-foreground">Nobody matches that</p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {editing && <TicketTypeDialog type={editing === 'new' ? null : editing} send={send} onClose={() => setEditing(null)} />}
      {isAddingGuest && <AddGuestDialog types={ticketTypes} send={send} onClose={() => setIsAddingGuest(false)} />}
    </div>
  );
}

function PaymentInstructions({ saved, canPayOnline, send }: { saved: string | null; canPayOnline: boolean; send: ReturnType<typeof useEventTickets>['send'] }) {
  const [text, setText] = useState(saved ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const isChanged = text.trim() !== (saved ?? '');

  const save = async () => {
    setIsSaving(true);
    try {
      await send('', 'PATCH', { paymentInstructions: text.trim() || null });
      toast.success('Saved');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save this');
    }
    setIsSaving(false);
  };

  return (
    <div className="space-y-2">
      <Label htmlFor="payment-instructions">How to pay</Label>
      <Textarea
        id="payment-instructions"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={DEFAULT_PAYMENT_INSTRUCTIONS}
        maxLength={500}
      />
      <p className="text-sm text-muted-foreground">
        {canPayOnline
          ? 'Buyers can pay online into your chapter’s Stripe account, and those are marked as paid for you. This is shown to people who pay another way.'
          : 'Shown to everyone who reserves a paid ticket. You mark each one as paid when the money arrives.'}
      </p>
      {isChanged && (
        <Button size="sm" onClick={save} disabled={isSaving}>
          Save
        </Button>
      )}
    </div>
  );
}
