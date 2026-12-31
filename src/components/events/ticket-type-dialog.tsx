'use client';

import { useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { TicketType } from '@/lib/events/queries';
import { ticketTypeSchema } from '@/lib/validations/tickets';
import type { SendTicketChange } from './use-event-tickets';

const toNumber = (text: string) => (text.trim() === '' ? null : Number(text));

/** Add a kind of ticket, or change the one passed in */
export function TicketTypeDialog({ type, send, onClose }: { type: TicketType | null; send: SendTicketChange; onClose: () => void }) {
  const [name, setName] = useState(type?.name ?? '');
  const [description, setDescription] = useState(type?.description ?? '');
  const [price, setPrice] = useState(type ? (type.priceCents / 100).toFixed(2) : '');
  const [quantity, setQuantity] = useState(type?.quantity?.toString() ?? '');
  const [maxPerPerson, setMaxPerPerson] = useState(String(type?.maxPerPerson ?? 10));
  const [salesEnd, setSalesEnd] = useState(type?.salesEndAt ? format(new Date(type.salesEndAt), "yyyy-MM-dd'T'HH:mm") : '');
  const [membersOnly, setMembersOnly] = useState(type?.audience === 'MEMBERS');
  const [isOnSale, setIsOnSale] = useState(type?.isOnSale ?? true);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const dollars = toNumber(price) ?? 0;
    const parsed = ticketTypeSchema.safeParse({
      name,
      description: description.trim() || null,
      priceCents: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN,
      quantity: toNumber(quantity),
      maxPerPerson: toNumber(maxPerPerson),
      audience: membersOnly ? 'MEMBERS' : 'EVERYONE',
      isOnSale,
      salesEndAt: salesEnd ? new Date(salesEnd) : null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError('');
    setIsSaving(true);
    try {
      await send(type ? `/ticket-types/${type.id}` : '/ticket-types', type ? 'PATCH' : 'POST', parsed.data);
      toast.success(type ? 'Ticket saved' : 'Ticket added');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the ticket');
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{type ? 'Change ticket' : 'Add a ticket'}</DialogTitle>
          <DialogDescription>
            {type && type.sold > 0
              ? 'A new price only counts for tickets people get from now on.'
              : 'For example "Member", "Guest" or "Early bird".'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ticket-name">Name</Label>
            <Input id="ticket-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ticket-description">What it includes (optional)</Label>
            <Input id="ticket-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ticket-price">Price in dollars</Label>
              <Input id="ticket-price" inputMode="decimal" placeholder="0 for free" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ticket-quantity">How many</Label>
              <Input id="ticket-quantity" inputMode="numeric" placeholder="No limit" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ticket-max">Most per person</Label>
              <Input id="ticket-max" inputMode="numeric" value={maxPerPerson} onChange={(e) => setMaxPerPerson(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ticket-end">Stop selling at (optional)</Label>
            <Input id="ticket-end" type="datetime-local" value={salesEnd} onChange={(e) => setSalesEnd(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="ticket-members">Members only</Label>
            <Switch id="ticket-members" checked={membersOnly} onCheckedChange={setMembersOnly} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="ticket-on-sale">On sale</Label>
            <Switch id="ticket-on-sale" checked={isOnSale} onCheckedChange={setIsOnSale} />
          </div>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {type ? 'Save' : 'Add ticket'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
