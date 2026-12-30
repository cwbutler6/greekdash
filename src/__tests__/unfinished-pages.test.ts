import { afterEach, describe, expect, it, vi } from "vitest";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    batch = { send };
  },
}));

import { isActiveLink } from "@/lib/active-link";
import { currentEventStatus } from "@/lib/event-status";
import { folderSpellings, normalizeFolder } from "@/lib/folder-path";
import { sendBroadcast } from "@/lib/mail";
import { safePath } from "@/lib/safe-path";
import { chapterNameSchema, suggestChapterSlug } from "@/lib/validations/chapter";
import { createEventSchema, updateEventSchema } from "@/lib/validations/event";
import { budgetInputSchema } from "@/lib/validations/finance";

afterEach(() => vi.clearAllMocks());

describe("broadcast emails", () => {
  const people = Array.from({ length: 150 }, (_, i) => `m${i}@example.com`);
  const data = { chapterName: "Abc", subject: "Hi", message: "Hello", senderName: "Mia" };

  it("counts only what was accepted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    send
      .mockResolvedValueOnce({ data: { data: people.slice(0, 100).map((_, i) => ({ id: `id${i}` })) }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "limit" } });
    const result = await sendBroadcast(people, data);
    expect(result.sent).toHaveLength(100);
    expect(result.failed).toEqual(people.slice(100));
  });
});

describe("events", () => {
  const event = { title: "Chapter meeting", location: "Library", startDate: "2027-01-05T18:00:00Z", endDate: "2027-01-05T19:00:00Z" };
  const status = (now: string, saved: "UPCOMING" | "CANCELED" = "UPCOMING") =>
    currentEventStatus({ ...event, status: saved }, new Date(now));

  it("goes by the clock unless canceled", () => {
    expect(status("2027-01-05T17:00:00Z")).toBe("UPCOMING");
    expect(status("2027-01-05T18:30:00Z")).toBe("ONGOING");
    expect(status("2027-01-06T00:00:00Z")).toBe("COMPLETED");
    expect(status("2027-01-05T17:00:00Z", "CANCELED")).toBe("CANCELED");
  });

  it("needs an end after the start and treats an empty limit as none", () => {
    expect(createEventSchema.safeParse({ ...event, capacity: "" }).success).toBe(true);
    expect(createEventSchema.safeParse({ ...event, endDate: event.startDate }).success).toBe(false);
  });

  it("changes only what was sent", () => {
    expect(updateEventSchema.parse({ status: "CANCELED" })).toEqual({ status: "CANCELED" });
  });
});

it("refuses a budget that ends before it starts", () => {
  const budget = { name: "Fall", amount: 500, startDate: "2027-01-01", endDate: "2027-05-01" };
  expect(budgetInputSchema.safeParse(budget).success).toBe(true);
  expect(budgetInputSchema.safeParse({ ...budget, endDate: "2026-12-31" }).success).toBe(false);
});

it("spells folders one way", () => {
  expect(normalizeFolder("minutes/2026/")).toBe("/minutes/2026");
  expect(normalizeFolder("/../secret")).toBe("/secret");
  expect(normalizeFolder(null)).toBe("/");
  expect(folderSpellings("/minutes")).toEqual(["/minutes", "/minutes/"]);
});

it("suggests an address from the chapter's name", () => {
  expect(suggestChapterSlug("Alpha Beta, Gamma!")).toBe("alpha-beta-gamma");
  expect(chapterNameSchema.safeParse("  a ").success).toBe(false);
});

it("only follows links within this site", () => {
  expect(safePath("/abc/join?token=t")).toBe("/abc/join?token=t");
  for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", ""]) expect(safePath(path)).toBeNull();
});

it("marks the open page in the menu", () => {
  expect(isActiveLink("/abc/portal/events", "/abc/portal/events", "/abc/portal")).toBe(true);
  expect(isActiveLink("/abc/portal/events", "/abc/portal", "/abc/portal")).toBe(false);
  expect(isActiveLink("/abc/portal/eventsx", "/abc/portal/events", "/abc/portal")).toBe(false);
});
