'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QuantityPicker } from '@/components/events/quantity-picker';
import { apiRequest } from '@/lib/api-client';
import { formatCents, formatPrice, ticketCount } from '@/lib/events/ticket-rules';

type SaleType = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  max: number;
  left: number | null;
  closedReason: string | null;
};

const FEW_LEFT = 10;

export function TicketForm({
  eventId,
  types,
  canPayOnline,
  paymentInstructions,
  buyer,
}: {
  eventId: string;
  types: SaleType[];
  canPayOnline: boolean;
  paymentInstructions: string;
  buyer: { name: string; email: string };
}) {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [guests, setGuests] = useState<Record<string, string>>({});
  const [name, setName] = useState(buyer.name);
  const [email, setEmail] = useState(buyer.email);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const chosen = types.filter((type) => counts[type.id]);
  const seats = chosen.flatMap((type) =>
    Array.from({ length: counts[type.id] }, (_, index) => ({ key: `${type.id}-${index}`, type }))
  );
  const totalCents = seats.reduce((sum, { type }) => sum + type.priceCents, 0);
  // The first ticket is the buyer's own
  const guestSeats = seats.slice(1);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (seats.length === 0) {
      setError('Choose at least one ticket');
      return;
    }
    setIsSending(true);
    try {
      const { path } = await apiRequest<{ path: string }>(`/api/event-tickets/${eventId}`, {
        body: {
          buyerName: name,
          buyerEmail: email,
          items: chosen.map((type) => ({
            ticketTypeId: type.id,
            names: seats.filter((seat) => seat.type === type).map((seat) => (seat === seats[0] ? '' : guests[seat.key] ?? '')),
          })),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          website,
        },
      });
      router.push(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setIsSending(false);
      router.refresh(); // Shows what is really left
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <ul className="divide-y rounded-md border">
        {types.map((type) => (
          <li key={type.id} className="flex items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="break-words font-medium">{type.name}</p>
              <p className="text-sm">{formatPrice(type.priceCents)}</p>
              {type.description && <p className="break-words text-sm text-muted-foreground">{type.description}</p>}
              {!type.closedReason && type.left !== null && type.left <= FEW_LEFT && (
                <p className="text-sm font-medium text-orange-700">{type.left} left</p>
              )}
            </div>
            {type.closedReason ? (
              <span className="shrink-0 text-sm font-medium text-muted-foreground">{type.closedReason}</span>
            ) : (
              <QuantityPicker
                label={type.name}
                value={counts[type.id] ?? 0}
                max={type.max}
                onChange={(value) => setCounts((prev) => ({ ...prev, [type.id]: value }))}
              />
            )}
          </li>
        ))}
      </ul>

      {seats.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="buyer-name">Your name</Label>
              <Input id="buyer-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="buyer-email">Your email</Label>
              <Input id="buyer-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={255} required />
            </div>
          </div>

          {guestSeats.length > 0 && (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Who are the other tickets for? (optional)</legend>
              {guestSeats.map(({ key, type }, index) => (
                <Input
                  key={key}
                  aria-label={`Name for ticket ${index + 2}, ${type.name}`}
                  placeholder={`Guest name (${type.name})`}
                  value={guests[key] ?? ''}
                  onChange={(e) => setGuests((prev) => ({ ...prev, [key]: e.target.value }))}
                  maxLength={80}
                />
              ))}
            </fieldset>
          )}

          {totalCents > 0 && (
            <div className="rounded-md border bg-muted p-4 text-sm">
              <p className="font-medium">Total: {formatCents(totalCents)}. You don&apos;t pay on this page.</p>
              {canPayOnline && <p className="mt-1">You can pay online on the next page. Or pay another way:</p>}
              <p className="mt-1 whitespace-pre-line break-words">{paymentInstructions}</p>
            </div>
          )}
        </>
      )}

      {/* Hidden from people, filled in by robots */}
      <div className="hidden" aria-hidden="true">
        <input name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" />
      </div>

      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={isSending || seats.length === 0}>
        {isSending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {seats.length === 0 ? 'Choose your tickets' : totalCents > 0 ? `Reserve ${ticketCount(seats.length)}` : `Get ${ticketCount(seats.length)}`}
      </Button>
    </form>
  );
}
