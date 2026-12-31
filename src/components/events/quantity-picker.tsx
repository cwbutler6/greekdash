import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function QuantityPicker({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Button type="button" variant="outline" size="icon" aria-label={`One fewer ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>
        <Minus className="h-4 w-4" />
      </Button>
      <span className="w-6 text-center font-medium tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button type="button" variant="outline" size="icon" aria-label={`One more ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}
