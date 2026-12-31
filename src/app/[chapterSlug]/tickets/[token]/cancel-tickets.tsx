'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api-client';

export function CancelTickets({ token, label }: { token: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isSaving, setIsSaving] = useState(false);

  const cancel = async () => {
    setIsSaving(true);
    try {
      await apiRequest(`/api/event-tickets/orders/${token}`, { method: 'DELETE' });
      router.replace(pathname);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not cancel your tickets');
      setIsSaving(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={isSaving}>
          I can&apos;t come
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Give up your {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            Your seats go back to the chapter for other people. You can&apos;t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep them</AlertDialogCancel>
          <AlertDialogAction onClick={cancel}>Cancel my tickets</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
