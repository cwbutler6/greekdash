// Adds one made-up chapter to the site, with a sign-in for app store reviewers.
// It works through the site's own API, only adds, sends no email, and stops if the
// chapter or the email is there already.
//
// On a Mac: node scripts/make-sample-chapter.mjs https://www.greekdash.com
// It makes up a password and saves it in the Keychain, as "GreekDash store reviewer".
// It never shows it. Elsewhere, give the password in REVIEW_PASSWORD.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const site = process.argv[2];
if (!site) throw new Error("Which site? For example: https://www.greekdash.com");
const email = "play-review@example.com"; // example.com never receives mail
const slug = "sample-chapter";

function savedPassword() {
  if (process.platform !== "darwin") throw new Error("Give the password in REVIEW_PASSWORD");
  const made = randomBytes(12).toString("hex");
  execFileSync("security", ["add-generic-password", "-a", email, "-s", "GreekDash store reviewer", "-w", made]);
  return made;
}

let token;
async function call(method, path, body) {
  const response = await fetch(site + path, {
    method,
    redirect: "manual",
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${answer.message ?? answer.error ?? ""}`);
  return answer;
}
const chapter = `/api/chapters/${slug}`;
const day = (days, hour = 23) => {
  const date = new Date(Date.now() + days * 864e5);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
};

const password = process.env.REVIEW_PASSWORD ?? savedPassword();
await call("POST", "/api/auth/register", { fullName: "Riley Sample", email, chapterName: "Sample Chapter", chapterSlug: slug, password });
token = (await call("POST", "/api/mobile/sign-in", { email, password })).token;
await call("PATCH", `${chapter}/finance/dues/email-settings`, { duesRemindersEnabled: false, duesReceiptsEnabled: false });

for (const [name, major, gradYear] of [
  ["Alex Sample", "Accounting", "2019"],
  ["Casey Sample", "Biology", "2021"],
  ["Drew Sample", "Education", "2017"],
  ["Jamie Sample", "Nursing", "2020"],
  ["Jordan Sample", "Marketing", "2018"],
  ["Morgan Sample", "Engineering", "2022"],
  ["Quinn Sample", "History", "2016"],
]) await call("POST", `${chapter}/members`, { person: { name, major, gradYear } });

const { members } = await call("GET", `${chapter}/members`);
const plan = await call("POST", `${chapter}/finance/dues/plans`, {
  name: "Annual dues", description: "Sample dues", amount: 150, frequency: "ANNUAL", applyToNewMembers: false,
});
const duesPlanId = plan.id ?? plan.plan?.id ?? plan.duesPlan?.id;
await call("POST", `${chapter}/finance/dues/assign`, { duesPlanId, memberIds: members.map((m) => m.userId), dueDate: day(60) });
const dues = await call("GET", `${chapter}/finance/dues`);
const payments = dues.duesPayments ?? dues.payments ?? dues;
const paid = new Set(["Alex Sample", "Casey Sample", "Jordan Sample", "Quinn Sample"]);
for (const payment of payments)
  if (paid.has(payment.user.name)) await call("PATCH", `${chapter}/finance/dues/payments/${payment.id}/status`, { status: "PAID" });

for (const [title, description, location, days, hours, capacity] of [
  ["Chapter meeting", "Monthly meeting. Officers share their reports.", "Community Center, Room 2", 12, 2, null],
  ["Community service day", "Sorting donations at the food pantry.", "Sample Food Pantry", 20, 3, 25],
  ["Spring social", "Food, music and games for members and guests.", "Riverside Park", 75, 4, 100],
  ["Chapter meeting", "Monthly meeting. Officers share their reports.", "Community Center, Room 2", 43, 2, null],
  ["Chapter meeting", "Monthly meeting. Officers share their reports.", "Community Center, Room 2", 103, 2, null],
  ["Summer planning day", "Planning the next year together.", "Community Center, Room 2", 180, 3, null],
]) {
  const startDate = day(days, 18);
  const { event } = await call("POST", `${chapter}/events`, {
    title, description, location, startDate, endDate: new Date(+startDate + hours * 36e5), capacity, isPublic: false,
  });
  if (title !== "Spring social") await call("POST", `${chapter}/events/${event.id}/rsvp`, { status: "GOING" });
}
console.log(`Made "${slug}" with ${members.length} members and ${payments.length} dues. Sign-in email: ${email}`);
