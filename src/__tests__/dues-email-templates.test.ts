import { expect, it } from "vitest";
import { emailTemplates } from "@/lib/mail";

it("lists every due in a reminder and keeps typed names out of the HTML", () => {
  const { html, text } = emailTemplates.duesReminder("Ann", "<b>Chapter</b>", [
    { planName: "Local", formattedAmount: "$150.00", dueDate: "January 22, 2027" },
    { planName: "<i>National</i>", formattedAmount: "$75.00", dueDate: "January 15, 2027 (today)" },
  ], "");
  for (const part of ["Local", "$150.00", "$75.00", "January 15, 2027 (today)"]) {
    expect(html).toContain(part);
    expect(text).toContain(part);
  }
  expect(html).not.toContain("<i>");
  expect(html).not.toContain("<b>Chapter");
});

it("writes a receipt with the amount, day and reference", () => {
  const { subject, html, text } = emailTemplates.duesReceipt("Ann", "Test & Co", "<i>Local</i>", "$150.00", "January 14, 2027", "d1");
  expect(subject).toBe("Dues receipt from Test & Co");
  for (const part of ["$150.00", "January 14, 2027", "d1"]) {
    expect(html).toContain(part);
    expect(text).toContain(part);
  }
  expect(html).not.toContain("<i>");
});
