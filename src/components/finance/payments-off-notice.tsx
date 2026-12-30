import { ONLINE_PAYMENTS_ENABLED } from "@/lib/payments-flag";

/** Says plainly that a page can't take money yet. Shows nothing once payments are on. */
export function PaymentsOffNotice({ children }: { children: React.ReactNode }) {
  if (ONLINE_PAYMENTS_ENABLED) return null;
  return (
    <p role="note" className="rounded-md border bg-secondary/50 p-4 text-sm">
      <strong>Online payments are off.</strong> {children}
    </p>
  );
}
