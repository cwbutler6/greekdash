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
import { budgetStatusLabels } from "@/lib/budget-status";
import type { BudgetStatus } from "@/generated/prisma";

interface BudgetFormProps {
  chapterSlug: string;
  budget?: {
    id: string;
    name: string;
    description: string | null;
    amount: number;
    startDate: Date;
    endDate: Date;
    status: BudgetStatus;
  };
}

const dayValue = (date?: Date) => date?.toISOString().slice(0, 10);

export function BudgetForm({ chapterSlug, budget }: BudgetFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listUrl = `/${chapterSlug}/admin/finance/budgets`;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/chapters/${chapterSlug}/finance/budgets${budget ? `/${budget.id}` : ""}`,
        {
          method: budget ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: text("name"),
            description: text("description") || null,
            amount: Number(text("amount")),
            startDate: text("startDate"),
            endDate: text("endDate"),
            status: text("status"),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.issues?.[0]?.message || data.error || "Could not save the budget");
      }
      await queryClient.invalidateQueries();
      toast.success(budget ? "Budget updated" : "Budget created");
      router.push(`${listUrl}/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the budget");
      setIsSaving(false);
    }
  };

  return (
    <Card className="max-w-2xl">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required maxLength={200} defaultValue={budget?.name} />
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
              defaultValue={budget?.amount}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="startDate">Starts</Label>
              <Input id="startDate" name="startDate" type="date" required defaultValue={dayValue(budget?.startDate)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">Ends</Label>
              <Input id="endDate" name="endDate" type="date" required defaultValue={dayValue(budget?.endDate)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <select
              id="status"
              name="status"
              defaultValue={budget?.status ?? "ACTIVE"}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {Object.entries(budgetStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Details (optional)</Label>
            <Textarea id="description" name="description" defaultValue={budget?.description ?? ""} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : budget ? "Save changes" : "Create budget"}
            </Button>
            <Button asChild variant="outline">
              <Link href={budget ? `${listUrl}/${budget.id}` : listUrl}>Cancel</Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
