import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { paymentMethods } from '@/lib/validations/tickets';

export type PaymentMethod = (typeof paymentMethods)[number];

/** How money was handed over. With `allowUnpaid`, "Not paid yet" is a choice too and comes back as null. */
export function PaymentMethodSelect({
  id,
  value,
  allowUnpaid = false,
  onChange,
}: {
  id: string;
  value: PaymentMethod | null;
  allowUnpaid?: boolean;
  onChange: (value: PaymentMethod | null) => void;
}) {
  return (
    <Select value={value ?? 'unpaid'} onValueChange={(next) => onChange(next === 'unpaid' ? null : (next as PaymentMethod))}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allowUnpaid && <SelectItem value="unpaid">Not paid yet</SelectItem>}
        {paymentMethods.map((method) => (
          <SelectItem key={method} value={method}>
            {allowUnpaid ? `Paid with ${method}` : method}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
