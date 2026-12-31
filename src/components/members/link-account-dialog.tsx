'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/** For someone on the list who signed up with a different email */
export function LinkAccountDialog({
  chapterSlug,
  membershipId,
  name,
  accounts,
  onClose,
  onLinked,
}: {
  chapterSlug: string;
  membershipId: string;
  name: string;
  accounts: { membershipId: string; label: string }[];
  onClose: () => void;
  onLinked: () => void;
}) {
  const [picked, setPicked] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = async () => {
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/members/${membershipId}/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountMembershipId: picked }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || 'Could not link them. Please try again.');
        return;
      }
      toast.success(`${name}'s record is now linked to their account`);
      if (data.repeatedPlans?.length > 0) {
        toast.warning(
          `They now have more than one due for ${data.repeatedPlans.join(', ')}. Check the Dues page and delete any you don't need.`,
          { duration: 15000 }
        );
      }
      onLinked();
    } catch {
      setError('Could not link them. Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Which member is {name}?</DialogTitle>
          <DialogDescription>
            Use this if they signed up with a different email. Their dues move to that member, and the two
            entries become one. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="link-account">Member who signed up</Label>
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger id="link-account" className="w-full">
              <SelectValue placeholder="Pick a member" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((account) => (
                <SelectItem key={account.membershipId} value={account.membershipId}>
                  {account.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancel</Button>
          <Button onClick={link} disabled={!picked || isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Link them
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
