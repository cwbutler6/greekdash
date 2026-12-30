'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { ExpenseStatus } from '@/generated/prisma';
import { formatCurrency } from '@/lib/utils/format';
import { useSingleRun } from '@/hooks/use-single-run';

interface ExpensePaidButtonProps {
  chapterSlug: string;
  expense: { id: string; title: string; amount: number; status: ExpenseStatus };
}

/** Marks an approved expense as paid, or undoes that. Shows nothing otherwise. */
export function ExpensePaidButton({ chapterSlug, expense }: ExpensePaidButtonProps) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const runOnce = useSingleRun();
  const isPaid = expense.status === 'PAID';

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/chapters/${chapterSlug}/finance/expenses/${expense.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: isPaid ? 'APPROVED' : 'PAID' }),
      });
      if (!res.ok) throw new Error('Failed to update expense');
    },
    onSuccess: () => {
      toast.success(isPaid ? 'Expense marked as not paid' : 'Expense marked as paid');
      setOpen(false);
      queryClient.invalidateQueries();
      router.refresh();
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  if (!isPaid && expense.status !== 'APPROVED') return null;

  const label = isPaid ? 'Mark as not paid' : 'Mark as paid';
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{label}?</AlertDialogTitle>
            <AlertDialogDescription>
              {isPaid
                ? `This takes ${formatCurrency(expense.amount)} for "${expense.title}" back out of your chapter's spending.`
                : `This records ${formatCurrency(expense.amount)} for "${expense.title}" as spent today. No money is sent.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={() => runOnce(() => mutation.mutateAsync())} disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving...' : label}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
