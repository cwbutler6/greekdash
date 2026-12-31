import type { z } from "zod";
import type { DuesStatus } from "./dues";
import type { EventStatus, RsvpStatus } from "./events";
import type { MembershipRole } from "./roles";
import type { ListedPerson } from "./roster";
import type { broadcastSchema } from "./validations/broadcast";
import type { createEventSchema, updateEventSchema } from "./validations/event";
import type { ProfileFormValues } from "./validations/profile";

// The site's API as the phone app sees it. Dates arrive as text.

export interface ChapterMembership {
  id: string;
  role: MembershipRole;
  chapter: {
    id: string;
    slug: string;
    name: string;
    primaryColor: string | null;
    secondaryColor: string | null;
  };
}

export interface MobileSession {
  token: string;
  user: { id: string; name: string | null; email: string };
  memberships: ChapterMembership[];
}

export interface ChapterEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  startDate: string;
  endDate: string;
  capacity: number | null;
  isPublic: boolean;
  status: EventStatus;
}

/** An event with any kind of ticket on sale takes tickets in place of RSVPs */
interface Ticketing {
  /** `rsvps` is how many are going */
  _count: { rsvps: number; tickets: number; ticketTypes: number };
  /** Each token opens a page with those tickets */
  userTickets: { token: string; count: number }[];
}

export interface EventListItem extends ChapterEvent, Ticketing {
  userRsvp: { status: RsvpStatus } | null;
}

export interface EventDetails {
  event: ChapterEvent & Ticketing;
  rsvpCounts: { going: number; notGoing: number; maybe: number };
  userRsvp: { status: RsvpStatus } | null;
}

export interface EventReply {
  id: string;
  status: RsvpStatus;
  user: { id: string; name: string | null };
}

export interface Due {
  id: string;
  amount: number;
  dueDate: string;
  paidAt: string | null;
  status: DuesStatus;
  duesPlan: { name: string } | null;
}

export interface MemberDue extends Due {
  user: { id: string; name: string | null; email: string | null };
}

export interface Member {
  id: string;
  role: MembershipRole;
  user: { name: string | null; email: string | null };
  profile: { major: string | null; gradYear: number | null; lineName: string | null } | null;
}

export interface JoinRequest {
  id: string;
  createdAt: string;
  user: { id: string; name: string | null; email: string | null };
}

export interface ChapterFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
}

export interface ChapterFolder {
  name: string;
  path: string;
}

type Request = (path: string, options?: { method?: string; body?: unknown }) => Promise<unknown>;

/** Every call the app makes, in one place. `request` sends it and throws when it fails. */
export function createApi(request: Request) {
  const get = <T>(path: string) => request(path) as Promise<T>;
  const send = <T = unknown>(method: string, path: string, body?: unknown) =>
    request(path, { method, body }) as Promise<T>;
  const chapter = (slug: string) => `/api/chapters/${encodeURIComponent(slug)}`;

  return {
    signIn: (email: string, password: string) =>
      send<MobileSession>("POST", "/api/mobile/sign-in", { email, password }),
    session: () => get<MobileSession>("/api/mobile/me"),
    deleteAccount: (password: string) => send("DELETE", "/api/mobile/me", { password }),
    addPhone: (token: string) => send("POST", "/api/mobile/devices", { token }),
    removePhone: (token: string) => send("DELETE", "/api/mobile/devices", { token }),

    events: (slug: string, tab: "upcoming" | "past", page = 1) =>
      get<{ events: EventListItem[]; pagination: { page: number; pages: number } }>(
        `${chapter(slug)}/events?tab=${tab}&page=${page}&limit=30`
      ),
    event: (slug: string, id: string) => get<EventDetails>(`${chapter(slug)}/events/${id}`),
    eventReplies: (slug: string, id: string) =>
      get<{ rsvps: EventReply[] }>(`${chapter(slug)}/events/${id}/rsvp?status=GOING&limit=100`),
    reply: (slug: string, id: string, status: RsvpStatus) =>
      send("POST", `${chapter(slug)}/events/${id}/rsvp`, { status }),
    createEvent: (slug: string, event: z.input<typeof createEventSchema>) =>
      send<{ event: ChapterEvent }>("POST", `${chapter(slug)}/events`, event),
    updateEvent: (slug: string, id: string, event: z.input<typeof updateEventSchema>) =>
      send<{ event: ChapterEvent }>("PATCH", `${chapter(slug)}/events/${id}`, event),

    myDues: (slug: string, userId: string) =>
      get<Due[]>(`${chapter(slug)}/finance/dues?userId=${encodeURIComponent(userId)}`),
    allDues: (slug: string) => get<MemberDue[]>(`${chapter(slug)}/finance/dues`),
    setDueStatus: (slug: string, id: string, status: DuesStatus) =>
      send("PATCH", `${chapter(slug)}/finance/dues/payments/${id}/status`, { status }),

    members: (slug: string, query: string, page = 1) =>
      send<{ members: Member[]; pagination: { page: number; totalPages: number; totalCount: number } }>(
        "POST",
        "/api/members/search",
        { chapterSlug: slug, query, page, limit: 50 }
      ),
    joinRequests: (slug: string) =>
      get<{ pendingMembers: JoinRequest[]; listed: ListedPerson[] }>(`${chapter(slug)}/admin/pending`),
    /** `rosterUserId` is who they are on the member list, or null for nobody. Without it, their email decides. */
    answerJoinRequest: (
      slug: string,
      answer: { memberId: string; action: "approve" | "reject"; rosterUserId?: string | null }
    ) => send<{ repeatedPlans?: string[] }>("PATCH", `${chapter(slug)}/admin/pending`, answer),
    announce: (slug: string, message: z.input<typeof broadcastSchema>) =>
      send<{ sentCount: number; failedCount: number }>("POST", `${chapter(slug)}/broadcasts`, message),

    files: (slug: string, folder: string, page = 1) =>
      get<{ files: ChapterFile[]; folders: ChapterFolder[]; pagination: { page: number; totalPages: number } }>(
        `${chapter(slug)}/files?folder=${encodeURIComponent(folder)}&page=${page}&pageSize=50`
      ),
    fileLink: (slug: string, id: string) => get<{ url: string }>(`${chapter(slug)}/files/${id}/download`),

    profile: (slug: string) => get<{ profile: ProfileFormValues }>(`${chapter(slug)}/profile`),
    saveProfile: (slug: string, profile: ProfileFormValues) => send("PUT", `${chapter(slug)}/profile`, profile),
  };
}
