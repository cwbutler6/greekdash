'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import type { Order } from '@/lib/events/queries';
import { formatCents } from '@/lib/events/ticket-rules';
import { PaymentMethodSelect, type PaymentMethod } from './payment-method-select';
import type { SendTicketChange } from './use-event-tickets';

export function MarkPaidDialog({ order, send, onClose }: { order: Order; send: SendTicketChange; onClose: () => void }) {
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    try {
      await send(`/orders/${order.id}`, 'PATCH', { action: 'paid', method });
      toast.success('Marked as paid');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not mark this as paid');
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark {formatCents(order.totalCents)} as paid</DialogTitle>
          <DialogDescription>
            From {order.buyerName}. This adds it to your chapter&apos;s transactions. It doesn&apos;t charge anyone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="paid-method">How did they pay?</Label>
          <PaymentMethodSelect id="paid-method" value={method} onChange={(value) => value && setMethod(value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={save} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Mark as paid
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
