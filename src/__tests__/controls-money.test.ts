import { describe, expect, it } from "vitest";
import { isPastDue, toDueDate } from "@/lib/dues-dates";
import { formatDate, formatDay } from "@/lib/utils/format";

describe("dues dates", () => {
  const due = toDueDate(new Date(2027, 0, 14));

  it("saves the day that was picked, whatever the time zone", () => {
    expect(due.toISOString()).toBe("2027-01-14T12:00:00.000Z");
    expect(formatDay(due)).toBe("Jan 14, 2027");
    for (const timeZone of ["America/New_York", "America/Los_Angeles", "Pacific/Honolulu"]) {
      expect(formatDate(due, { month: "short", day: "numeric", timeZone })).toBe("Jan 14");
    }
  });

  it("isn't overdue until the due day is over", () => {
    expect(isPastDue(due, new Date("2027-01-14T23:59:00-05:00"))).toBe(false);
    expect(isPastDue(due, new Date("2027-01-14T23:59:00-10:00"))).toBe(false);
    expect(isPastDue(due, new Date("2027-01-15T09:00:00-05:00"))).toBe(true);
    // Dues saved before this change were midnight in the browser's time zone
    expect(isPastDue("2027-01-14T05:00:00.000Z", new Date("2027-01-14T20:00:00-05:00"))).toBe(false);
  });
});
