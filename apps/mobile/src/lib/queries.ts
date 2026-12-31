import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Alert } from "react-native";
import type { DuesStatus } from "@greekdash/shared/dues";
import type { RsvpStatus } from "@greekdash/shared/events";
import { repeatedDuesMessage } from "@greekdash/shared/roster";
import { api } from "./api";
import { useChapter } from "./session";

// Every key starts with the chapter, so switching chapters never mixes them up.

export function useEvents(tab: "upcoming" | "past") {
  const { slug } = useChapter();
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: [slug, "events", tab],
      queryFn: ({ pageParam }) => api.events(slug, tab, pageParam),
      initialPageParam: 1,
      getNextPageParam: ({ pagination: { page, pages } }) => (page < pages ? page + 1 : undefined),
      select: (data: InfiniteData<Awaited<ReturnType<typeof api.events>>>) => data.pages.flatMap(({ events }) => events),
    })
  );
}

export function useEvent(id: string) {
  const { slug } = useChapter();
  return useQuery({ queryKey: [slug, "events", "one", id], queryFn: () => api.event(slug, id) });
}

export function useEventReplies(id: string) {
  const { slug } = useChapter();
  return useQuery({
    queryKey: [slug, "events", "replies", id],
    queryFn: async () => (await api.eventReplies(slug, id)).rsvps,
  });
}

export function useReply(id: string) {
  const { slug } = useChapter();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: (status: RsvpStatus) => api.reply(slug, id, status),
    onSettled: () => queries.invalidateQueries({ queryKey: [slug, "events"] }),
  });
}

export function useMyDues() {
  const { slug, user } = useChapter();
  return useQuery({ queryKey: [slug, "dues", "mine"], queryFn: () => api.myDues(slug, user.id) });
}

export function useAllDues() {
  const { slug, isAdmin } = useChapter();
  return useQuery({ queryKey: [slug, "dues", "all"], queryFn: () => api.allDues(slug), enabled: isAdmin });
}

export function useSetDueStatus() {
  const { slug } = useChapter();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: DuesStatus }) => api.setDueStatus(slug, id, status),
    onSettled: () => queries.invalidateQueries({ queryKey: [slug, "dues"] }),
  });
}

export function useMembers(search: string) {
  const { slug } = useChapter();
  return useInfiniteQuery({
    queryKey: [slug, "members", search],
    queryFn: ({ pageParam }) => api.members(slug, search, pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ pagination: { page, totalPages } }) => (page < totalPages ? page + 1 : undefined),
    placeholderData: (previous) => previous, // Keeps the list up while someone types
  });
}

export function useJoinRequests() {
  const { slug, isAdmin } = useChapter();
  return useQuery({
    queryKey: [slug, "requests"],
    queryFn: () => api.joinRequests(slug),
    enabled: isAdmin,
  });
}

export function useAnswerJoinRequest() {
  const { slug } = useChapter();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: (answer: Parameters<typeof api.answerJoinRequest>[1]) => api.answerJoinRequest(slug, answer),
    onSuccess: ({ repeatedPlans }) => {
      if (repeatedPlans?.length) Alert.alert("Check their dues", repeatedDuesMessage(repeatedPlans));
    },
    onSettled: () => queries.invalidateQueries({ queryKey: [slug] }), // Members and dues change too
  });
}

export function useFiles(folder: string) {
  const { slug } = useChapter();
  return useInfiniteQuery({
    queryKey: [slug, "files", folder],
    queryFn: ({ pageParam }) => api.files(slug, folder, pageParam),
    initialPageParam: 1,
    getNextPageParam: ({ pagination: { page, totalPages } }) => (page < totalPages ? page + 1 : undefined),
  });
}

export function useProfile() {
  const { slug } = useChapter();
  return useQuery({ queryKey: [slug, "profile"], queryFn: async () => (await api.profile(slug)).profile });
}

/** Pulling a page down loads it again. The spinner is only for that, not for quiet updates. */
export function usePullToRefresh(...lists: { refetch: () => Promise<unknown> }[]) {
  const [refreshing, setRefreshing] = useState(false);
  const refetches = lists.map(({ refetch }) => refetch);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled(refetches.map((refetch) => refetch()));
    setRefreshing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, refetches);
  return { refreshing, onRefresh };
}
