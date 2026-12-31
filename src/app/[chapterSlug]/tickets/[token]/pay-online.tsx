'use client';

import { useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api-client';

export function PayOnline({ token, amount }: { token: string; amount: string }) {
  const [isOpening, setIsOpening] = useState(false);

  const pay = async () => {
    setIsOpening(true);
    try {
      const { url } = await apiRequest<{ url: string }>(`/api/event-tickets/orders/${token}/checkout`, { method: 'POST' });
      window.location.assign(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open the payment page');
      setIsOpening(false);
    }
  };

  return (
    <Button onClick={pay} disabled={isOpening} className="mt-3 w-full sm:w-auto">
      {isOpening ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
      Pay {amount} online
    </Button>
  );
}
