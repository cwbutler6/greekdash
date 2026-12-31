'use client';

import { Checkbox } from '@/components/ui/checkbox';

/** Shown only when the chapter has dues plans marked "Apply to New Members" */
export function NewMemberDuesCheckbox({
  planNames,
  checked,
  onChange,
}: {
  planNames: string[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  if (planNames.length === 0) return null;
  return (
    <div className="flex items-start gap-2">
      <Checkbox id="give-dues" className="mt-0.5" checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <label htmlFor="give-dues" className="text-sm">
        Give them new member dues ({planNames.join(', ')}), due in 30 days
      </label>
    </div>
  );
}
