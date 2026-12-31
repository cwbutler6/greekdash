'use client';

import { useState } from 'react';
import { CheckCircle, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface OnlineDuesCardProps {
  chapterSlug: string;
  state: 'off' | 'unfinished' | 'ready';
  isOwner: boolean;
}

const TEXT = {
  off: 'Connect a Stripe account for your chapter and members can pay dues by card. The money goes straight to your chapter. Stripe takes its fee from each payment, and GreekDash takes nothing.',
  unfinished: 'Your Stripe account is not ready yet. Stripe may need more details, or may still be checking them.',
  ready: 'Members can pay their dues online. The money goes straight to your chapter\'s Stripe account, where you can see payouts and give refunds.',
};

export function OnlineDuesCard({ chapterSlug, state, isOwner }: OnlineDuesCardProps) {
  const [opening, setOpening] = useState(false);

  const openStripe = async () => {
    setOpening(true);
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/finance/stripe-connect`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.href = data.url;
    } catch (error) {
      toast.error((error instanceof Error && error.message) || "Stripe didn't open. Please try again.");
      setOpening(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {state === 'ready' ? <CheckCircle className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
          {state === 'ready' ? 'Online dues are on' : 'Take dues online'}
        </CardTitle>
        <CardDescription>{TEXT[state]}</CardDescription>
      </CardHeader>
      <CardContent>
        {state === 'ready' ? (
          <Button asChild variant="outline">
            <a href="https://dashboard.stripe.com" target="_blank" rel="noopener noreferrer">Open Stripe</a>
          </Button>
        ) : isOwner ? (
          <Button onClick={openStripe} disabled={opening}>
            {opening ? 'Opening Stripe...' : state === 'off' ? 'Connect Stripe' : 'Continue Stripe setup'}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">Only the chapter&apos;s owner can set this up.</p>
        )}
      </CardContent>
    </Card>
  );
}
