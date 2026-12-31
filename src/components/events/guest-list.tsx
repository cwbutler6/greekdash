'use client';

import { useState } from 'react';
import { MoreVertical } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Order } from '@/lib/events/queries';
import { formatCents, ticketCount } from '@/lib/events/ticket-rules';
import type { OrderAction } from '@/lib/validations/tickets';
import { MarkPaidDialog } from './mark-paid-dialog';
import { browserTimeZone, type SendTicketChange } from './use-event-tickets';

export function PaymentBadge({ order }: { order: Order }) {
  switch (order.paymentStatus) {
    case 'FREE':
      return <Badge variant="outline">Free</Badge>;
    case 'PAID':
      return (
        <Badge variant="secondary" className="bg-green-100 text-green-800">
          Paid {formatCents(order.totalCents)}{order.paymentMethod && `, ${order.paymentMethod}`}
        </Badge>
      );
    case 'REFUNDED':
      return <Badge variant="outline">Refunded {formatCents(order.totalCents)}</Badge>;
    case 'UNPAID':
      // Nobody owes anything for tickets they gave back
      return order.canceledAt ? null : (
        <Badge variant="secondary" className="bg-orange-100 text-orange-900">
          Owes {formatCents(order.totalCents)}
        </Badge>
      );
  }
}

export function GuestList({ chapterSlug, orders, send }: { chapterSlug: string; orders: Order[]; send: SendTicketChange }) {
  const [paying, setPaying] = useState<Order | null>(null);
  const [canceling, setCanceling] = useState<Order | null>(null);

  const change = async (order: Order, body: OrderAction, done: string) => {
    try {
      await send(`/orders/${order.id}`, 'PATCH', body);
      toast.success(done);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'That did not work. Please try again.');
    }
  };

  const copyLink = async (order: Order) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${chapterSlug}/tickets/${order.token}`);
      toast.success('Ticket link copied');
    } catch {
      toast.error('Your browser did not allow copying');
    }
  };

  return (
    <>
      <div className="rounded-md border">
        <Table stackOnPhone>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Tickets</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order) => {
              const checkedIn = order.tickets.filter((ticket) => ticket.checkedInAt).length;
              return (
                <TableRow key={order.id} className={order.canceledAt ? 'opacity-60' : undefined}>
                  <TableCell className="whitespace-normal">
                    <p className="break-words font-medium max-md:pr-10">{order.buyerName}</p>
                    <p className="break-all text-xs text-muted-foreground">{order.buyerEmail ?? 'No email'}</p>
                  </TableCell>
                  <TableCell data-label="Tickets" className="whitespace-normal">
                    <div className="max-md:text-right">
                      <p>
                        {ticketCount(order.tickets.length)}
                        {checkedIn > 0 && `, ${checkedIn} checked in`}
                      </p>
                      <p className="break-words text-xs text-muted-foreground">
                        {order.tickets.map((ticket) => `${ticket.attendeeName} (${ticket.ticketType.name})`).join(', ')}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell data-label="Payment">
                    <div className="flex flex-wrap gap-2 max-md:justify-end">
                      {order.canceledAt && <Badge variant="outline">Canceled</Badge>}
                      <PaymentBadge order={order} />
                    </div>
                    {order.paymentNote && (
                      <p className="mt-1 max-w-72 whitespace-pre-line break-words text-xs text-orange-900 max-md:text-right">{order.paymentNote}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {(!order.canceledAt || order.paymentStatus === 'PAID') && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="max-md:absolute max-md:right-1 max-md:top-2">
                            <span className="sr-only">Actions for {order.buyerName}</span>
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {order.canceledAt ? (
                            <DropdownMenuItem onClick={() => change(order, { action: 'refund' }, 'Marked as refunded')}>
                              Mark as refunded
                            </DropdownMenuItem>
                          ) : (
                            <>
                              {order.paymentStatus === 'UNPAID' && (
                                <DropdownMenuItem onClick={() => setPaying(order)}>Mark as paid</DropdownMenuItem>
                              )}
                              {order.paymentStatus === 'PAID' && order.paymentMethod !== 'Online' && (
                                <DropdownMenuItem onClick={() => change(order, { action: 'unpaid' }, 'Marked as not paid')}>
                                  Mark as not paid
                                </DropdownMenuItem>
                              )}
                              {order.buyerEmail && (
                                <DropdownMenuItem
                                  onClick={() => change(order, { action: 'email', timeZone: browserTimeZone() }, 'Tickets emailed')}
                                >
                                  Email tickets again
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => copyLink(order)}>Copy ticket link</DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => setCanceling(order)}>
                                Cancel tickets
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {paying && <MarkPaidDialog order={paying} send={send} onClose={() => setPaying(null)} />}

      <AlertDialog open={!!canceling} onOpenChange={(open) => !open && setCanceling(null)}>
        {canceling && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel {canceling.buyerName}&apos;s tickets?</AlertDialogTitle>
              <AlertDialogDescription>
                {ticketCount(canceling.tickets.length)} will stop working and the seats open up again. They are not emailed about it.
                {canceling.paymentStatus === 'PAID' &&
                  ` They paid ${formatCents(canceling.totalCents)}. ${canceling.paymentMethod === 'Online' ? 'To give it back, refund it in your Stripe dashboard first.' : "GreekDash can't send money back, so say what you did with it."}`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep tickets</AlertDialogCancel>
              {canceling.paymentStatus === 'PAID' && (
                <AlertDialogAction onClick={() => change(canceling, { action: 'cancel', refunded: true }, 'Canceled and marked as refunded')}>
                  Cancel, I gave it back
                </AlertDialogAction>
              )}
              <AlertDialogAction onClick={() => change(canceling, { action: 'cancel', refunded: false }, 'Tickets canceled')}>
                {canceling.paymentStatus === 'PAID' ? 'Cancel, we kept it' : 'Cancel tickets'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  );
}
