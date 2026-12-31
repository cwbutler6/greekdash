'use client';

import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCents, formatPrice } from '@/lib/events/ticket-rules';
import type { TicketType } from '@/lib/events/queries';
import { PaymentMethodSelect, type PaymentMethod } from './payment-method-select';
import { QuantityPicker } from './quantity-picker';
import { browserTimeZone, type SendTicketChange } from './use-event-tickets';

const MAX_PER_TYPE = 20;

/** An officer adds somebody by hand. At the door they are checked in right away. */
export function AddGuestDialog({
  types,
  atDoor = false,
  send,
  onClose,
}: {
  types: TicketType[];
  atDoor?: boolean;
  send: SendTicketChange;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [counts, setCounts] = useState<Record<string, number>>(types.length === 1 ? { [types[0].id]: 1 } : {});
  const [paidWith, setPaidWith] = useState<PaymentMethod | null>(atDoor ? 'Cash' : null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const chosen = types.filter((type) => counts[type.id]);
  const totalCents = chosen.reduce((sum, type) => sum + type.priceCents * counts[type.id], 0);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter a name');
    if (chosen.length === 0) return setError('Choose at least one ticket');
    setError('');
    setIsSaving(true);
    try {
      const { emailed } = await send<{ emailed: boolean }>('/orders', 'POST', {
        buyerName: name,
        buyerEmail: email,
        items: chosen.map((type) => ({ ticketTypeId: type.id, names: Array(counts[type.id]).fill('') })),
        paidWith: totalCents > 0 ? paidWith : null,
        checkIn: atDoor,
        timeZone: browserTimeZone(),
      });
      if (atDoor) toast.success(`${name.trim()} is in`);
      else if (email && !emailed) toast.warning(`${name.trim()} was added, but the email with the tickets could not be sent`);
      else toast.success(emailed ? `${name.trim()} was added and emailed` : `${name.trim()} was added`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add this guest');
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{atDoor ? 'Add a walk-in' : 'Add a guest'}</DialogTitle>
          <DialogDescription>
            {atDoor ? 'They are checked in as soon as you add them.' : 'With an email address, they get their tickets by email.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="guest-name">Name</Label>
            <Input id="guest-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          {!atDoor && (
            <div className="space-y-2">
              <Label htmlFor="guest-email">Email (optional)</Label>
              <Input id="guest-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} />
            </div>
          )}
          <ul className="divide-y rounded-md border">
            {types.map((type) => (
              <li key={type.id} className="flex items-center justify-between gap-4 p-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{type.name}</p>
                  <p className="text-sm text-muted-foreground">{formatPrice(type.priceCents)}</p>
                </div>
                <QuantityPicker
                  label={type.name}
                  value={counts[type.id] ?? 0}
                  max={MAX_PER_TYPE}
                  onChange={(value) => setCounts((prev) => ({ ...prev, [type.id]: value }))}
                />
              </li>
            ))}
          </ul>
          {totalCents > 0 && (
            <div className="space-y-2">
              <Label htmlFor="guest-paid">Payment of {formatCents(totalCents)}</Label>
              <PaymentMethodSelect id="guest-paid" value={paidWith} allowUnpaid onChange={setPaidWith} />
            </div>
          )}
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {atDoor ? 'Add and check in' : 'Add guest'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
