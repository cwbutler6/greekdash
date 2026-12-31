import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { CalendarDays, CheckCircle, MapPin } from 'lucide-react';
import { EventTime } from '@/components/events/event-time';
import { PublicShell } from '@/components/events/public-shell';
import { prisma } from '@/lib/db';
import { DEFAULT_PAYMENT_INSTRUCTIONS, eventClosedReason, formatCents, ticketCount } from '@/lib/events/ticket-rules';
import { CancelTickets } from './cancel-tickets';

// The address is the key to these tickets, so keep it out of search engines and other sites' logs
export const metadata: Metadata = {
  title: 'Your tickets | GreekDash',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function TicketsPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterSlug: string; token: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { chapterSlug, token } = await params;
  const { new: justOrdered } = await searchParams;
  const order = await prisma.eventOrder.findFirst({
    where: { token, chapter: { slug: chapterSlug } },
    include: {
      event: true,
      chapter: { select: { name: true, slug: true, primaryColor: true } },
      tickets: { orderBy: { createdAt: 'asc' }, include: { ticketType: { select: { name: true } } } },
    },
  });
  if (!order) notFound();

  const { event, chapter, tickets } = order;
  const closed = eventClosedReason(event);
  const isCanceled = !!order.canceledAt;
  const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
  // An officer's phone camera opens the door page on this ticket
  const qrCodes = await Promise.all(
    tickets.map(({ code }) =>
      QRCode.toString(`${baseUrl}/${chapter.slug}/admin/events/${event.id}/check-in?code=${code}`, { type: 'svg', margin: 0 })
    )
  );

  return (
    <PublicShell chapter={chapter}>
      {justOrdered && !isCanceled && (
        <p role="status" className="mb-6 rounded-md border border-green-200 bg-green-50 p-4 text-green-900">
          <span className="font-medium">You&apos;re on the list.</span>{' '}
          {justOrdered === 'emailed'
            ? `We emailed this page to ${order.buyerEmail}.`
            : "We couldn't email you, so save this page now. It is the only way back to your tickets."}
        </p>
      )}

      <h1 className="break-words text-2xl font-bold tracking-tight text-gray-900">{event.title}</h1>
      <div className="mt-3 space-y-2 text-gray-700">
        <p className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-5 w-5 shrink-0" />
          <EventTime start={event.startDate.toISOString()} end={event.endDate.toISOString()} />
        </p>
        <p className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0" />
          <span className="min-w-0 break-words">{event.location}</span>
        </p>
      </div>

      {(isCanceled || closed) && (
        <p className="mt-6 rounded-md border bg-white p-4 font-medium">
          {isCanceled ? 'These tickets were canceled.' : closed}
          {isCanceled && order.paymentStatus === 'REFUNDED' && ` The chapter marked ${formatCents(order.totalCents)} as given back.`}
        </p>
      )}

      {!isCanceled && order.paymentStatus === 'UNPAID' && event.status !== 'CANCELED' && (
        <div className="mt-6 rounded-md border border-orange-300 bg-orange-50 p-4 text-orange-950">
          <p className="font-medium">You owe {formatCents(order.totalCents)}</p>
          <p className="mt-1 whitespace-pre-line break-words text-sm">
            {event.paymentInstructions || DEFAULT_PAYMENT_INSTRUCTIONS}
          </p>
        </div>
      )}
      {!isCanceled && order.paymentStatus === 'PAID' && (
        <p className="mt-6 flex items-center gap-2 font-medium text-green-800">
          <CheckCircle className="h-5 w-5" /> Paid {formatCents(order.totalCents)}
        </p>
      )}

      {!isCanceled && event.status !== 'CANCELED' && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {tickets.map((ticket, index) => (
            <li key={ticket.id} className="rounded-lg border bg-white p-5 text-center">
              <p className="break-words text-lg font-semibold">{ticket.attendeeName}</p>
              <p className="break-words text-sm text-muted-foreground">{ticket.ticketType.name}</p>
              {ticket.checkedInAt ? (
                <p className="my-10 flex items-center justify-center gap-2 font-medium text-green-800">
                  <CheckCircle className="h-5 w-5" /> Checked in
                </p>
              ) : (
                <div
                  role="img"
                  aria-label={`QR code for ticket ${ticket.code}`}
                  className="mx-auto my-4 w-44"
                  dangerouslySetInnerHTML={{ __html: qrCodes[index] }}
                />
              )}
              <p className="font-mono tracking-widest">{ticket.code}</p>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Link href={`/${chapter.slug}/events/${event.id}`} className="text-sm underline">
          Event page
        </Link>
        {!isCanceled && !closed && order.paymentStatus !== 'PAID' && !tickets.some((ticket) => ticket.checkedInAt) && (
          <CancelTickets token={token} label={ticketCount(tickets.length)} />
        )}
      </div>
    </PublicShell>
  );
}
