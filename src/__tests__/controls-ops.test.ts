import { describe, expect, it } from "vitest";
import { createEventSchema } from "@/lib/validations/event";
import { toCsv } from "@/lib/utils/csv";

const event = {
  title: "Chapter meeting",
  location: "HQ",
  startDate: "2027-01-15T19:00:00Z",
  endDate: "2027-01-15T21:00:00Z",
};

describe("event capacity", () => {
  it("accepts a whole number or no limit", () => {
    expect(createEventSchema.safeParse({ ...event, capacity: 40 }).success).toBe(true);
    expect(createEventSchema.safeParse({ ...event, capacity: "40" }).data?.capacity).toBe(40);
    expect(createEventSchema.safeParse({ ...event, capacity: null }).success).toBe(true);
    expect(createEventSchema.safeParse(event).success).toBe(true);
  });

  it("refuses part of a person, none, and more than the database can hold", () => {
    for (const capacity of [1.5, 0, -5, 99999999999, "abc"]) {
      expect(createEventSchema.safeParse({ ...event, capacity }).success).toBe(false);
    }
  });
});

describe("RSVP export", () => {
  it("keeps commas, quotes and line breaks inside one cell", () => {
    expect(toCsv([['O\'Neil, "Red"', "a\nb"]])).toBe('\uFEFF"O\'Neil, ""Red""","a\nb"');
  });

  it("does not let a name run as a formula", () => {
    expect(toCsv([["=1+1"]])).toBe("\uFEFF'=1+1");
  });
});
