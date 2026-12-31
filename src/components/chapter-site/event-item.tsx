import { LocalTime } from "@/components/ui/local-time";
import type { SiteEvent } from "@/lib/chapter-site/load";

/** One public event in a list on a chapter's website */
export function EventItem({ event }: { event: SiteEvent }) {
  return (
    <li className="grid gap-x-8 gap-y-1 border-t py-6 md:grid-cols-[15rem_1fr]">
      <p className="font-semibold text-(--site-ink)">
        <LocalTime date={event.startDate} />
      </p>
      <div className="min-w-0">
        <h3 className="text-xl font-bold break-words">{event.title}</h3>
        {event.location && <p className="text-muted-foreground break-words">{event.location}</p>}
        {event.description && (
          <p className="mt-2 max-w-prose whitespace-pre-line break-words">{event.description}</p>
        )}
      </div>
    </li>
  );
}
