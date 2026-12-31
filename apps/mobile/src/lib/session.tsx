import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ChapterMembership, MobileSession } from "@greekdash/shared/api";
import { isAdminRole } from "@greekdash/shared/roles";
import { api, currentApiToken, setApiToken, setSignedOutHandler } from "./api";
import { deleteOpenedFiles, isFirstRun } from "./files";
import { turnOffNotifications } from "./notifications";
import { deleteSecret, readSecret, saveSecret } from "./secrets";

interface SessionValue {
  /** "starting" until the phone's storage was read */
  status: "starting" | "signed-out" | "signed-in";
  session?: MobileSession;
  /** The chapter being looked at. Missing if this person isn't in one yet. */
  membership?: ChapterMembership;
  loadError: Error | null;
  retry: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Removes everything from the phone without telling the site, once the account is gone */
  forget: () => Promise<void>;
  chooseChapter: (slug: string) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

const KEY = ["session"];

async function keepToken(session: MobileSession) {
  setApiToken(session.token);
  await saveSecret("session", session.token);
  // Signed out while this was being saved
  if (!currentApiToken()) await deleteSecret("session");
  return session;
}

/** An answer that arrives after signing out must not sign the person back in. */
async function refreshSession() {
  const askedWith = currentApiToken();
  const session = await api.session();
  if (currentApiToken() !== askedWith) throw new Error("Signed out");
  return keepToken(session);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queries = useQueryClient();
  const [status, setStatus] = useState<SessionValue["status"]>("starting");
  const [chapterSlug, setChapterSlug] = useState<string | null>(null);

  const forget = useCallback(async () => {
    setApiToken(null);
    setStatus("signed-out");
    setChapterSlug(null);
    queries.clear();
    deleteOpenedFiles();
    await Promise.all([deleteSecret("session"), deleteSecret("chapter"), deleteSecret("phone")]);
  }, [queries]);

  useEffect(() => {
    setSignedOutHandler(() => void forget());
    (async () => {
      deleteOpenedFiles();
      if (isFirstRun()) return forget();
      const [token, chapter] = await Promise.all([readSecret("session"), readSecret("chapter")]);
      setApiToken(token);
      setChapterSlug(chapter);
      setStatus(token ? "signed-in" : "signed-out");
    })().catch(forget);
  }, [forget]);

  // Asked again whenever the app comes back to the front, so a new role shows without signing in again
  const { data: session, error, refetch } = useQuery({
    queryKey: KEY,
    queryFn: refreshSession,
    enabled: status === "signed-in",
  });

  const value = useMemo<SessionValue>(() => {
    const memberships = session?.memberships ?? [];
    const approved = memberships.filter(({ role }) => role !== "PENDING_MEMBER");
    return {
      status,
      session,
      membership: approved.find(({ chapter }) => chapter.slug === chapterSlug) ?? approved[0],
      loadError: session ? null : error,
      retry: () => void refetch(),
      signIn: async (email, password) => {
        queries.setQueryData(KEY, await keepToken(await api.signIn(email, password)));
        setStatus("signed-in");
      },
      signOut: async () => {
        // Can fail without a connection. The phone was also told to stop, so sign out anyway.
        await turnOffNotifications().catch(() => {});
        await forget();
      },
      forget,
      chooseChapter: (slug) => {
        setChapterSlug(slug);
        void saveSecret("chapter", slug);
      },
    };
  }, [status, session, chapterSlug, error, refetch, queries, forget]);

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error("useSession needs a SessionProvider");
  return value;
}

/** For screens that only show once someone is signed in and in a chapter. */
export function useChapter() {
  const { session, membership } = useSession();
  if (!session || !membership) throw new Error("No chapter");
  return {
    user: session.user,
    slug: membership.chapter.slug,
    chapter: membership.chapter,
    role: membership.role,
    isAdmin: isAdminRole(membership.role),
  };
}
