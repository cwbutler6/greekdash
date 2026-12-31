import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import type { EventTickets } from '@/lib/events/queries';

/** An event's tickets for its officers, and a way to change them. `poll` keeps two doors in step. */
export function useEventTickets(chapterSlug: string, eventId: string, { poll = false } = {}) {
  const queryClient = useQueryClient();
  const queryKey = ['event-tickets', eventId];
  const base = `/api/chapters/${chapterSlug}/events/${eventId}`;

  const query = useQuery<EventTickets>({
    queryKey,
    queryFn: async () => {
      const response = await fetch(`${base}/tickets`);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? 'Could not load the tickets');
      return data;
    },
    staleTime: 0,
    retry: 1,
    refetchInterval: poll ? 10_000 : false,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey });

  /** Sends a change, then loads the tickets again. Also after a refusal, since that means something had changed. */
  const send = async <T = unknown>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> => {
    try {
      return await apiRequest<T>(`${base}${path}`, { method, body });
    } finally {
      await refresh();
    }
  };

  return { ...query, send };
}

export type SendTicketChange = ReturnType<typeof useEventTickets>['send'];

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
