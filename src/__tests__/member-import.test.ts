import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma";
import { MOVED_WITH_PERSON, memberEmail } from "@/lib/roster";
import { type KnownMember, guessColumns, reviewRows, rowsToPeople } from "@/lib/member-import";
import { decodeText, parseCsv } from "@/lib/utils/csv-read";
import { toCsv } from "@/lib/utils/csv";
import { readRosterChoice } from "@/lib/approve-member";

vi.mock("@/lib/services/finance-service", () => ({ financeService: {} }));

const member = (over: Partial<KnownMember>): KnownMember => ({
  name: "Ana Cruz", email: "ana@example.com", hasAccount: true, isPending: false, isActive: true, ...over,
});
const row = (line: number, person: object) => ({ line, person: { name: "Sam Lee", ...person } });

describe("reading a spreadsheet", () => {
  it("reads quotes, line breaks inside a cell, and blank cells", () => {
    expect(parseCsv('\uFEFFName,Note\r\n"Lee, Sam","said ""hi""\nthen left"\r\nAna,\r\n')).toEqual([
      ["Name", "Note"], ["Lee, Sam", 'said "hi"\nthen left'], ["Ana", ""],
    ]);
  });

  it("reads rows pasted from a spreadsheet and semicolon files", () => {
    expect(parseCsv("Name\tEmail\nLee, Sam\ts@x.com")).toEqual([["Name", "Email"], ["Lee, Sam", "s@x.com"]]);
    expect(parseCsv("Name;Email\nSam;s@x.com")[1]).toEqual(["Sam", "s@x.com"]);
  });

  it("keeps accents from files saved by older Excel", () => {
    expect(decodeText(new Uint8Array([74, 111, 115, 233]).buffer)).toBe("José");
    expect(decodeText(new TextEncoder().encode("José").buffer as ArrayBuffer)).toBe("José");
  });

  it("matches column names, each field once", () => {
    expect(guessColumns(["First Name", "LAST", "E-mail", "Cell Phone", "Dues", "Email"])).toEqual([
      "firstName", "lastName", "email", "phone", null, null,
    ]);
  });

  it("builds names from what the list has", () => {
    const names = (rows: string[][], columns: Parameters<typeof rowsToPeople>[1]) =>
      rowsToPeople(rows, columns, false).map(({ person }) => person.name);
    expect(names([["Sam", "Lee"]], ["firstName", "lastName"])).toEqual(["Sam Lee"]);
    expect(names([["Lee, Sam"], ["Sam Lee, Jr."], ["Sam Lee, Ph.D."]], ["name"])).toEqual([
      "Sam Lee", "Sam Lee, Jr.", "Sam Lee, Ph.D.",
    ]);
  });

  it("skips blank rows but keeps the spreadsheet's row numbers", () => {
    expect(rowsToPeople([["Name"], ["Ana"], [""], ["Sam"]], ["name"], true).map(({ line }) => line)).toEqual([2, 4]);
  });

  it("can read the member list we export", () => {
    const [header, person] = parseCsv(toCsv([["Name", "Email", "Role", "Graduation Year"], ["Ana Cruz", "ana@x.com", "MEMBER", "2020"]]));
    expect(rowsToPeople([header, person], guessColumns(header), true)[0].person).toMatchObject({
      name: "Ana Cruz", email: "ana@x.com", gradYear: "2020",
    });
  });
});

describe("deciding what to do with each row", () => {
  const review = (rows: ReturnType<typeof row>[], members: KnownMember[] = []) =>
    reviewRows(rows, members).map(({ status, reason }) => [status, reason]);

  it("adds people with or without an email", () => {
    expect(review([row(2, { email: "" }), row(3, { name: "Bo", email: " BO@x.com " })])).toEqual([["add", null], ["add", null]]);
    expect(reviewRows([row(3, { email: " BO@x.com " })], [])[0].person?.email).toBe("bo@x.com");
  });

  it("skips anyone already here, whatever capitals either side used", () => {
    const rows = [row(2, { email: "ana@example.com" })];
    expect(review(rows, [member({ email: "Ana@Example.com" })])).toEqual([["skip", "Already a member"]]);
    expect(review(rows, [member({ hasAccount: false })])).toEqual([["skip", "Already on your member list"]]);
    expect(review(rows, [member({ isPending: true })])[0][1]).toMatch(/Pending Members/);
    expect(review(rows, [member({ isActive: false })])[0][1]).toMatch(/deactivated/);
  });

  it("skips an email repeated in the list", () => {
    expect(review([row(2, { email: "a@x.com" }), row(3, { name: "Al", email: "A@x.com" })])[1]).toEqual(["skip", "Same email as row 2"]);
  });

  it("asks about people with the same name instead of guessing", () => {
    expect(review([row(2, { name: "ana  CRUZ" })], [member({})])[0][0]).toBe("check");
    expect(review([row(2, {}), row(3, { email: "other@x.com" })])[1]).toEqual(["check", "Same name as row 2"]);
  });

  it("says what is wrong with a row", () => {
    expect(review([row(2, { name: " " }), row(3, { email: "nope" }), row(4, { gradYear: "'19" })])).toEqual([
      ["problem", "Name is missing"],
      ["problem", "That email address doesn't look right"],
      ["problem", "Graduation year should have 4 digits, like 2026"],
    ]);
  });
});

describe("people without an account", () => {
  it("uses the officer's email only when there is no account email", () => {
    expect(memberEmail({ email: "own@x.com", contactEmail: "typed@x.com" })).toBe("own@x.com");
    expect(memberEmail({ email: null, contactEmail: "typed@x.com" })).toBe("typed@x.com");
    expect(memberEmail({ email: null, contactEmail: null })).toBeNull();
  });

  it("tells no choice apart from choosing nobody", () => {
    expect(readRosterChoice(null)).toBeUndefined();
    expect(readRosterChoice({ rosterUserId: null })).toBeNull();
    expect(readRosterChoice({ rosterUserId: "u" })).toBe("u");
  });

  // Joining deletes the stand-in User, and the database then deletes or blocks
  // whatever still points at it. If this fails, you added a column that points at
  // User: if it can hold a member who has no account, move it in linkRosterPerson
  // and add it to MOVED_WITH_PERSON. If only someone signed in can be there, add
  // it to this list.
  it("moves every record a person without an account can have", () => {
    const needsAnAccount = [
      "Account.userId", "Session.userId", "PushDevice.userId", "AuditLog.userId", "EventRSVP.userId", "Event.createdById",
      "Invite.acceptedById", "Invite.createdById", "Membership.deactivatedBy", "Expense.submittedById",
      "Expense.approvedById", "FeedbackRequest.userId", "File.uploaderId", "DuesPlanAssignment.assignedBy",
      "DonationCampaign.createdById", "Donation.userId", "EventOrder.userId",
    ];
    const pointsAtUser = Prisma.dmmf.datamodel.models.flatMap((model) =>
      model.fields.flatMap((field) =>
        field.type === "User" && field.relationFromFields?.length ? [`${model.name}.${field.relationFromFields[0]}`] : []
      )
    );
    expect(pointsAtUser.sort()).toEqual([...MOVED_WITH_PERSON, ...needsAnAccount].sort());
  });
});
