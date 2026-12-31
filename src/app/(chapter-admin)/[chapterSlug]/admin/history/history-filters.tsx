"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { endOfDay, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CHANGE_AREAS } from "@/lib/change-areas";

/** The address holds exact times; the form shows days in the reader's time zone */
function toDay(value: string | null) {
  const date = value ? new Date(value) : null;
  return date && !isNaN(date.getTime()) ? format(date, "yyyy-MM-dd") : "";
}

export function HistoryFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const query = new URLSearchParams();
    if (value("q")) query.set("q", value("q"));
    if (value("area")) query.set("area", value("area"));
    if (value("from")) query.set("from", new Date(`${value("from")}T00:00:00`).toISOString());
    if (value("to")) query.set("to", endOfDay(new Date(`${value("to")}T00:00:00`)).toISOString());
    router.push(query.size ? `${pathname}?${query}` : pathname);
  }

  return (
    // The key puts the address's filters back in the form when it changes
    <form
      key={searchParams.toString()}
      onSubmit={apply}
      className="grid grid-cols-2 items-end gap-3 lg:gap-4 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
    >
      <div className="col-span-2 space-y-2 lg:col-span-1">
        <Label htmlFor="history-q">Search</Label>
        <Input id="history-q" name="q" maxLength={100} placeholder="A name, plan or expense" defaultValue={searchParams.get("q") ?? ""} />
      </div>
      <div className="col-span-2 space-y-2 lg:col-span-1">
        <Label htmlFor="history-area">About</Label>
        <select
          id="history-area"
          name="area"
          defaultValue={searchParams.get("area") ?? ""}
          className="flex h-9 max-md:min-h-11 w-full rounded-md border border-input bg-transparent px-3 text-base md:text-sm"
        >
          <option value="">Everything</option>
          {Object.entries(CHANGE_AREAS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="history-from">From</Label>
        <Input id="history-from" name="from" type="date" defaultValue={toDay(searchParams.get("from"))} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="history-to">To</Label>
        <Input id="history-to" name="to" type="date" defaultValue={toDay(searchParams.get("to"))} />
      </div>
      <div className="flex gap-2">
        <Button type="submit">Show</Button>
        {searchParams.size > 0 && (
          <Button type="button" variant="ghost" onClick={() => router.push(pathname)}>Clear</Button>
        )}
      </div>
    </form>
  );
}
