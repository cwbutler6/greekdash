"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ExpenseFormProps {
  chapterSlug: string;
  budgets: { id: string; name: string }[];
  expense?: {
    id: string;
    title: string;
    description: string | null;
    amount: number;
    receiptUrl: string | null;
    budgetId: string | null;
  };
}

export function ExpenseForm({ chapterSlug, budgets, expense }: ExpenseFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listUrl = `/${chapterSlug}/admin/finance/expenses`;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/chapters/${chapterSlug}/finance/expenses${expense ? `/${expense.id}` : ""}`,
        {
          method: expense ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: text("title"),
            description: text("description") || null,
            amount: Number(text("amount")),
            receiptUrl: text("receiptUrl") || null,
            budgetId: text("budgetId") || null,
          }),
        }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.issues?.[0]?.message || data.error || "Could not save the expense");
      }
      await queryClient.invalidateQueries({ queryKey: ["expenses", chapterSlug] });
      toast.success(expense ? "Expense updated" : "Expense submitted");
      router.push(listUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the expense");
      setIsSaving(false);
    }
  };

  return (
    <Card className="max-w-2xl">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">What was it for?</Label>
            <Input id="title" name="title" required maxLength={200} defaultValue={expense?.title} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="amount">Amount (USD)</Label>
            <Input
              id="amount"
              name="amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              required
              defaultValue={expense?.amount}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="budgetId">Budget (optional)</Label>
            <select
              id="budgetId"
              name="budgetId"
              defaultValue={expense?.budgetId ?? ""}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">No budget</option>
              {budgets.map((budget) => (
                <option key={budget.id} value={budget.id}>
                  {budget.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Details (optional)</Label>
            <Textarea id="description" name="description" defaultValue={expense?.description ?? ""} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="receiptUrl">Link to the receipt (optional)</Label>
            <Input
              id="receiptUrl"
              name="receiptUrl"
              type="url"
              pattern="https?://.*"
              title="A link that starts with https://"
              placeholder="https://"
              defaultValue={expense?.receiptUrl ?? ""}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : expense ? "Save changes" : "Submit expense"}
            </Button>
            <Button asChild variant="outline">
              <Link href={listUrl}>Cancel</Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
