'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

interface DuesEmailSettingsProps {
  remindersEnabled: boolean;
  receiptsEnabled: boolean;
  /** False when the site has no daily job set up, so reminders could never go out */
  remindersAvailable: boolean;
}

export function DuesEmailSettings({ remindersEnabled, receiptsEnabled, remindersAvailable }: DuesEmailSettingsProps) {
  const { chapterSlug } = useParams() as { chapterSlug: string };
  const router = useRouter();
  const [reminders, setReminders] = useState(remindersEnabled);
  const [receipts, setReceipts] = useState(receiptsEnabled);
  const [saving, setSaving] = useState(false);

  const save = async (
    setting: 'duesRemindersEnabled' | 'duesReceiptsEnabled',
    on: boolean,
    show: (on: boolean) => void,
    name: string
  ) => {
    show(on);
    setSaving(true);
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/finance/dues/email-settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [setting]: on }),
      });
      if (!response.ok) throw new Error();
      toast.success(`${name} turned ${on ? 'on' : 'off'}`);
      router.refresh();
    } catch {
      show(!on);
      toast.error("That didn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-md border p-4 space-y-4" aria-labelledby="dues-emails-heading">
      <h2 id="dues-emails-heading" className="text-lg font-semibold">Automatic emails</h2>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="dues-reminders">Remind members about unpaid dues</Label>
          <p className="text-sm text-muted-foreground">
            {remindersAvailable
              ? 'Each morning, members with unpaid dues get an email a week before the due date, on the day, a week late and 30 days late. Dues more than 36 days late are left alone.'
              : "Automatic reminders aren't available yet. You can still send one from All Payments."}
          </p>
        </div>
        <Switch
          id="dues-reminders"
          checked={reminders}
          disabled={saving || (!remindersAvailable && !reminders)}
          onCheckedChange={(on) => save('duesRemindersEnabled', on, setReminders, 'Reminders')}
        />
      </div>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="dues-receipts">Email a receipt when dues are marked paid</Label>
          <p className="text-sm text-muted-foreground">
            The member gets the amount, the date and a reference number. Dues already marked paid don&apos;t get one.
          </p>
        </div>
        <Switch
          id="dues-receipts"
          checked={receipts}
          disabled={saving}
          onCheckedChange={(on) => save('duesReceiptsEnabled', on, setReceipts, 'Receipts')}
        />
      </div>
    </section>
  );
}
