'use client';

import { type FormEvent, useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NewMemberDuesCheckbox } from './new-member-dues-checkbox';

const FIELDS = [
  { key: 'name', label: 'Full name', type: 'text' },
  { key: 'email', label: 'Email (optional)', type: 'email' },
  { key: 'phone', label: 'Phone (optional)', type: 'tel' },
  { key: 'gradYear', label: 'Graduation year (optional)', type: 'text' },
  { key: 'major', label: 'Major (optional)', type: 'text' },
  { key: 'lineName', label: 'Line name (optional)', type: 'text' },
] as const;

export type PersonValues = Record<(typeof FIELDS)[number]['key'], string>;

/**
 * Adds someone who has no account, or changes what was typed about them.
 * Give it a `key` that changes per person, so it starts with their details.
 */
export function PersonDialog({
  chapterSlug,
  membershipId,
  initialValues,
  newMemberPlans,
  onClose,
  onSaved,
}: {
  chapterSlug: string;
  /** Left out when adding someone new */
  membershipId?: string;
  initialValues?: PersonValues;
  newMemberPlans: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [giveDues, setGiveDues] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when someone here has the same name, so the next press adds them anyway
  const [sameName, setSameName] = useState(false);
  const isNew = !membershipId;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    const form = new FormData(event.currentTarget);
    const person = Object.fromEntries(FIELDS.map(({ key }) => [key, String(form.get(key) ?? '')]));
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/chapters/${chapterSlug}/members${isNew ? '' : `/${membershipId}`}`,
        {
          method: isNew ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isNew ? { person, giveDues: giveDues && newMemberPlans.length > 0, allowSameName: sameName } : { person }
          ),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setSameName(data.sameName === true);
        setError(data.error || 'Could not save. Please try again.');
        return;
      }
      toast.success(isNew ? `${person.name.trim()} is on your member list` : 'Details saved');
      if (data.duesGiven === false) {
        toast.error("Their dues couldn't be added. Assign them on the Dues page.");
      }
      onSaved();
    } catch {
      setError('Could not save. Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? 'Add a member' : 'Edit details'}</DialogTitle>
          <DialogDescription>
            {isNew
              ? "They don't need an account, and we won't email them. You can record their dues right away."
              : 'Once they sign up, they manage their own details.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(({ key, label, type }) => (
              <div key={key} className={key === 'name' || key === 'email' ? 'space-y-2 sm:col-span-2' : 'space-y-2'}>
                <Label htmlFor={`person-${key}`}>{label}</Label>
                <Input
                  id={`person-${key}`}
                  name={key}
                  type={type}
                  inputMode={key === 'gradYear' ? 'numeric' : undefined}
                  autoComplete="off"
                  required={key === 'name'}
                  defaultValue={initialValues?.[key] ?? ''}
                  onChange={() => setSameName(false)}
                />
              </div>
            ))}
          </div>
          {isNew && <NewMemberDuesCheckbox planNames={newMemberPlans} checked={giveDues} onChange={setGiveDues} />}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
              {sameName && '. If this is a different person, press Add anyway.'}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {!isNew ? 'Save' : sameName ? 'Add anyway' : 'Add member'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
