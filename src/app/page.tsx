import Link from "next/link";
import { DuesStatusLabel, type DuesStatus } from "@/components/ui/dues-status";
import { Logo } from "@/components/ui/logo";
import { CONTACT_EMAIL } from "@/lib/contact";
import { ONLINE_DUES_ENABLED } from "@/lib/online-dues-flag";
import { cn } from "@/lib/utils";

// The page names this year and next year, so rebuild it daily
export const revalidate = 86400;

const gutter = "px-[clamp(20px,5.5vw,80px)]";
const headline = "font-extrabold tracking-[-0.035em] [font-stretch:108%]";
const sectionTitle = cn(headline, "text-[clamp(40px,5vw,72px)] leading-[0.98]");
const smallSectionTitle = cn(headline, "max-w-[14ch] text-[clamp(34px,3.9vw,56px)] leading-none");
const button =
  "inline-flex min-h-[54px] items-center justify-center rounded-bl-[12px] px-[26px] text-lg font-bold transition-opacity hover:opacity-85 focus-visible:outline-3 focus-visible:outline-offset-3";
const petrolButton = cn(button, "bg-primary text-primary-foreground focus-visible:outline-primary");
const brandButton = cn(button, "bg-brand text-brand-foreground focus-visible:outline-brand");
const textLink =
  "inline-flex min-h-[54px] items-center text-lg font-bold underline decoration-2 underline-offset-[5px] hover:decoration-4";
const navLink = "inline-flex min-h-11 items-center text-[17px] font-semibold hover:underline underline-offset-4";

const sampleDues: [string, DuesStatus][] = [
  ["Angela W.", "PAID"],
  ["Bernard T.", "PAID"],
  ["Carla M.", "OVERDUE"],
  ["Derrick J.", "PAID"],
  ["Evelyn R.", "PENDING"],
  ["Frank S.", "WAIVED"],
];

const sampleGuests = [
  ["Gloria P.", "Member ticket", true],
  ["Harold N.", "Guest ticket", true],
  ["Irene S.", "Guest ticket", false],
] as const;

const sampleChanges = [
  ["Marked Angela W.'s Annual dues ($150.00) as paid", "Carla M., 9:12 AM"],
  ['Approved expense "Banquet hall deposit" ($250.00)', "Evelyn R., 9:40 AM"],
  ["Changed Derrick J.'s role from Member to Admin", "Evelyn R., 10:05 AM"],
];

const officerTasks = [
  ["Bring in your member list", "Import a spreadsheet or add people one at a time. They don't need an account to be on the list, and importing emails nobody."],
  ["Decide who gets in", "Invite members, approve people who ask to join, and choose who is an admin."],
  ["Look after the money", "Set budgets, log and approve expenses, and assign dues so members can see what they owe."],
  ["Send dues reminders", "Turn on automatic emails before and after the due date, and receipts when dues are marked paid. Both are off until you choose them."],
  ["Run events", "Collect RSVPs, or offer free and paid tickets to members and guests. Check people in at the door."],
  ["Publish a chapter website", "Pages about the chapter, its officers, events and photos, a contact form, and pages of your own."],
  ["Email the chapter", "Send announcements from one place."],
  ["Keep the files", "Store the chapter's documents and photos where the next officer can find them."],
];

/**
 * What the page says about paying online. It follows the switch that turns
 * online dues and tickets on, so the page is right after the same deploy.
 */
const payments = ONLINE_DUES_ENABLED
  ? {
      dues: "Members can pay online once your chapter connects its own Stripe account. They can still pay by check, cash or transfer, and you mark it paid.",
      duesNote: "Online payments go straight to your chapter. Stripe takes its fee from each one. GreekDash never holds the money and takes nothing.",
      tickets: "Buyers can pay online if your chapter has connected Stripe, or pay you another way and you mark it paid.",
      cost: "Paid plans are turned off right now. If members pay online, Stripe takes its fee from each payment and GreekDash takes nothing.",
      answer: "Yes, once your chapter's owner connects a US Stripe account for the chapter. The money goes straight to that account, less Stripe's fee. GreekDash takes nothing. The same goes for event tickets.",
    }
  : {
      dues: "Members pay you the way they do now: check, cash or transfer. You mark it paid. They log in and see it.",
      duesNote: "GreekDash does not collect the money. Online payments are turned off right now.",
      tickets: "Buyers pay your chapter directly, and you mark the ticket paid.",
      cost: "Paid plans and online payments are turned off right now.",
      answer: "Not yet. You can assign dues, send reminders and mark dues paid, and members can see what they owe. Online payments are turned off right now, for dues and for event tickets.",
    };

const questions = [
  ["What does it cost?", "Nothing right now, for chapters with up to 30 members. If we bring in paid plans, we will tell you first."],
  ["Can members pay dues through GreekDash?", payments.answer],
  ["Does every member need an account?", "No. You can keep members on the list and record their dues without one. When they join, their dues records move to their account."],
  ["Will GreekDash email my members?", "Not when you add or import them. They get an email when you invite, approve or message them, and when they get event tickets. Automatic dues reminders and receipts stay off unless you turn them on."],
  ["Do event guests need an account?", "No. Guests sign up on the event's page and get a link to their ticket."],
  ["Is GreekDash part of a national organization?", "No. GreekDash is independent and is not endorsed by any fraternity, sorority, council or school."],
  ["How do I get my information deleted?", `Email ${CONTACT_EMAIL}. The Privacy Policy says what we keep and who can see it.`],
];

function SampleHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-10 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 pb-4">
      <h3 className="text-2xl font-extrabold tracking-[-0.02em]">{children}</h3>
      <span className="text-base text-muted-foreground">Sample data</span>
    </div>
  );
}

/**
 * Two interlocking blocks, the same shape as the logo: `next` sits on top and
 * laps over `current`.
 */
function Handover({
  current,
  next,
  nextClassName,
  tailClassName = "mb-[clamp(36px,7vw,104px)]",
}: {
  current: React.ReactNode;
  next: React.ReactNode;
  nextClassName: string;
  /** How far the lower right piece stops above the bottom edge */
  tailClassName?: string;
}) {
  return (
    <div>
      <div className="flex gap-2">
        <div aria-hidden="true" className="relative mt-[clamp(28px,6vw,88px)] w-[17%] shrink-0 bg-primary">
          <svg viewBox="0 0 48 48" className="absolute bottom-0 left-full size-12 fill-primary">
            <path d="M0 0V48H48A48 48 0 0 1 0 0Z" />
          </svg>
        </div>
        <div className={cn("relative mb-2 min-w-0 flex-1 rounded-bl-[40px]", nextClassName)}>{next}</div>
      </div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1 bg-primary text-primary-foreground">{current}</div>
        <div
          aria-hidden="true"
          className={cn("-mt-2 w-[17%] shrink-0", tailClassName, nextClassName)}
        />
      </div>
    </div>
  );
}

export default function Home() {
  const thisYear = new Date().getFullYear();
  const nextYear = thisYear + 1;
  const yearNumber = cn(headline, "text-[clamp(64px,12vw,172px)] leading-[0.8] tracking-[-0.05em]");
  const yearRow = "flex flex-wrap items-end justify-between gap-x-10 gap-y-[22px] py-[clamp(22px,2.6vw,38px)]";
  const yearText = "basis-[330px] text-[clamp(18px,1.6vw,22px)] leading-[1.4]";

  return (
    <div className="overflow-hidden bg-card text-lg text-foreground">
      <div className="bg-brand text-brand-foreground">
        <header className={cn(gutter, "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-[18px]")}>
          <Link href="/" className="inline-flex min-h-11 items-center">
            <Logo tone="mono" className="text-[27px]" />
          </Link>
          <nav aria-label="Main" className="flex flex-wrap gap-x-[clamp(18px,2vw,32px)]">
            <a href="#features" className={navLink}>What it does</a>
            <a href="#pricing" className={navLink}>Cost</a>
            <a href="#faq" className={navLink}>Questions</a>
            <Link href="/login" className={navLink}>Log in</Link>
          </nav>
        </header>

        <section className={cn(gutter, "pt-[clamp(36px,4.6vw,66px)] pb-[clamp(40px,4.6vw,66px)]")}>
          <h1 className={cn(headline, "text-[clamp(32px,10.4vw,154px)] leading-[0.9] tracking-[-0.045em]")}>
            Officers change.
            <br />
            The books stay.
          </h1>
          <div className="mt-[clamp(28px,3.4vw,48px)] flex flex-wrap items-end justify-between gap-x-16 gap-y-7">
            <p className="basis-[600px] text-[clamp(20px,1.9vw,26px)] font-medium leading-[1.38]">
              Keep your members, dues records, budgets, events, files and website in one place, kept
              with the chapter and not with one officer. GreekDash is an early product, and we are looking for
              our first chapters to test it.
            </p>
            <div className="flex flex-wrap gap-x-7 gap-y-3">
              <Link href="/signup" className={petrolButton}>Create your chapter</Link>
              <Link href="/login" className={textLink}>Log in</Link>
            </div>
          </div>
        </section>

        <Handover
          nextClassName="bg-card text-card-foreground"
          next={
            <div className={cn(yearRow, "pr-[clamp(20px,5.5vw,80px)] pl-[clamp(24px,3vw,48px)]")}>
              <div className={yearNumber}>{nextYear}</div>
              <p className={yearText}>
                Give the next officer the admin role. The same members, files and records are there.
              </p>
            </div>
          }
          current={
            <div className={cn(yearRow, "pr-[clamp(20px,3vw,48px)] pl-[clamp(20px,5.5vw,80px)]")}>
              <div className={cn(yearNumber, "text-secondary")}>{thisYear}</div>
              <p className={yearText}>
                This year&apos;s officer records dues, logs expenses, sets budgets and shares files.
              </p>
            </div>
          }
        />
      </div>

      <section
        className={cn(gutter, "flex flex-wrap items-center gap-x-[88px] gap-y-12 py-[clamp(64px,8vw,128px)]")}
      >
        <div className="min-w-0 flex-[1_1_320px]">
          <h2 className={sectionTitle}>Know who has paid and who has not.</h2>
          <p className="mt-[26px] max-w-[42ch] text-xl leading-normal">
            {payments.dues}
          </p>
          <p className="mt-4 max-w-[42ch] text-xl leading-normal text-muted-foreground">
            {payments.duesNote}
          </p>
        </div>
        <div className="min-w-0 flex-[1.15_1_320px]">
          <table className="w-full border-collapse text-left">
            <caption className="pb-4 text-left">
              <span className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
                <span className="text-2xl font-extrabold tracking-[-0.02em]">Chapter dues</span>
                <span className="text-base text-muted-foreground">Sample data</span>
              </span>
            </caption>
            <thead>
              <tr className="border-t-3 border-primary text-base text-muted-foreground">
                <th scope="col" className="py-[11px] pr-2 font-medium">Member</th>
                <th scope="col" className="px-2 py-[11px] font-medium">Status</th>
                <th scope="col" className="py-[11px] pl-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {sampleDues.map(([name, status]) => (
                <tr key={name} className="border-t">
                  <th scope="row" className="py-[15px] pr-2 font-semibold">{name}</th>
                  <td className="px-2 py-[15px]">
                    <DuesStatusLabel status={status} className="text-base" />
                  </td>
                  <td className="py-[15px] pl-2 text-right font-semibold">$150.00</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="features" className="flex flex-wrap items-stretch bg-background">
        <div className="min-w-0 flex-[1.9_1_340px] py-[clamp(56px,7vw,112px)] pr-[clamp(20px,5vw,72px)] pl-[clamp(20px,5.5vw,80px)]">
          <h2 className={cn(sectionTitle, "mb-[clamp(32px,4vw,56px)]")}>What officers can do today</h2>
          {officerTasks.map(([title, description]) => (
            <div key={title} className="flex flex-wrap gap-x-8 gap-y-1.5 border-t-2 border-primary py-5">
              <h3 className="flex-[1_1_230px] text-[22px] font-bold leading-tight">{title}</h3>
              <p className="flex-[1.35_1_270px] leading-normal text-muted-foreground">{description}</p>
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-[clamp(40px,5vw,72px)] bg-secondary px-[clamp(20px,3.4vw,52px)] pt-[clamp(56px,7vw,112px)] pb-[clamp(48px,5vw,72px)]">
          <div>
            <h2 className="mb-[30px] max-w-[22ch] text-[22px] font-bold leading-[1.35] [font-stretch:100%] tracking-[-0.015em]">
              Members who join can log in to see
            </h2>
            <ul className="grid gap-[clamp(10px,1.6vw,24px)]">
              {["Events", "Files", "Their dues", "The member list"].map((item) => (
                <li key={item} className={cn(headline, "text-[clamp(36px,3.7vw,52px)] leading-[1.08]")}>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-card pt-7 pr-[clamp(20px,3vw,40px)] pb-10 pl-[clamp(24px,2.6vw,36px)]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
              <h3 className="text-[22px] font-bold">What a member sees</h3>
              <span className="text-base text-muted-foreground">Sample data</span>
            </div>
            <p className="mt-[26px] font-semibold">{nextYear} dues</p>
            <div className={cn(headline, "-ml-[0.04em] text-[clamp(76px,7.4vw,106px)] leading-[0.95] tracking-[-0.05em]")}>
              $150
            </div>
            <p className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-1">
              <DuesStatusLabel status="PENDING" />
              <span>Due February 28</span>
            </p>
          </div>
        </div>
      </section>

      <section className={cn(gutter, "grid gap-x-[88px] gap-y-16 py-[clamp(64px,8vw,128px)] lg:grid-cols-2")}>
        <div className="min-w-0">
          <h2 className={smallSectionTitle}>Know who is coming, and who is in.</h2>
          <p className="mt-[22px] max-w-[46ch] text-xl leading-normal">
            Set ticket types, prices and limits. Guests sign up without an account. At the door, find
            a name or scan the ticket with your phone&apos;s camera.
          </p>
          <p className="mt-4 max-w-[46ch] text-xl leading-normal text-muted-foreground">{payments.tickets}</p>
          <SampleHeading>At the door</SampleHeading>
          <ul className="border-t-3 border-primary">
            {sampleGuests.map(([name, ticket, isIn]) => (
              <li key={name} className="flex items-center justify-between gap-4 border-b py-[15px]">
                <span>
                  <span className="block font-semibold">{name}</span>
                  <span className="block text-base text-muted-foreground">{ticket}</span>
                </span>
                <span className={cn("shrink-0 text-base font-bold", !isIn && "text-muted-foreground")}>
                  {isIn ? "Checked in" : "Not here yet"}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0">
          <h2 className={smallSectionTitle}>See who changed what, and when.</h2>
          <p className="mt-[22px] max-w-[46ch] text-xl leading-normal">
            Changes to dues, expenses, budgets, tickets and member roles are recorded with a name and
            a time.
          </p>
          <p className="mt-4 max-w-[46ch] text-xl leading-normal text-muted-foreground">
            Admins can search the history. Nobody can edit or delete an entry in GreekDash.
          </p>
          <SampleHeading>Change history</SampleHeading>
          <ul className="border-t-3 border-primary">
            {sampleChanges.map(([change, who]) => (
              <li key={change} className="border-b py-[15px]">
                <span className="block font-semibold">{change}</span>
                <span className="block text-base text-muted-foreground">{who}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="pricing"
        className={cn(
          gutter,
          "flex flex-wrap items-end justify-between gap-x-16 gap-y-8 bg-primary py-[clamp(56px,7vw,112px)] text-primary-foreground"
        )}
      >
        <h2 className={cn(headline, "max-w-[7ch] flex-[1_1_320px] text-[clamp(52px,9.4vw,138px)] leading-[0.9] tracking-[-0.045em]")}>
          Free while we test
        </h2>
        <div className="basis-[420px]">
          <p className="mb-7 text-[21px] leading-[1.45] text-secondary">
            Chapters with up to 30 members can use GreekDash for free.{" "}
            {payments.cost}
          </p>
          <Link href="/signup" className={brandButton}>Create your chapter</Link>
        </div>
      </section>

      <section
        id="faq"
        className={cn(gutter, "flex flex-wrap gap-x-[88px] gap-y-9 pt-[clamp(64px,8vw,128px)] pb-[clamp(40px,6vw,96px)]")}
      >
        <h2 className={cn(sectionTitle, "flex-[1_1_300px]")}>Questions officers ask</h2>
        <div className="min-w-0 flex-[1.7_1_320px]">
          {questions.map(([question, answer]) => (
            <div key={question} className="pb-[34px]">
              <h3 className="mb-2 text-[23px] font-bold leading-tight">{question}</h3>
              <p className="max-w-[62ch] leading-[1.55] text-muted-foreground [overflow-wrap:anywhere]">{answer}</p>
            </div>
          ))}
        </div>
      </section>

      <footer>
        <Handover
          nextClassName="bg-brand text-brand-foreground"
          tailClassName="mb-0"
          next={
            <div className="py-[clamp(40px,6vw,88px)] pr-[clamp(20px,5.5vw,80px)] pl-[clamp(24px,3vw,48px)]">
              <h2 className={cn(headline, "max-w-[12ch] text-[clamp(40px,5.8vw,84px)] leading-[0.98]")}>
                Want to help us test it?
              </h2>
              <p className="mt-[22px] mb-7 max-w-[34ch] text-[clamp(18px,1.6vw,22px)] leading-[1.45]">
                Set up your chapter, try it for a few weeks and tell us what is missing.
              </p>
              <div className="flex flex-wrap gap-x-7 gap-y-3">
                <Link href="/signup" className={petrolButton}>Create your chapter</Link>
                <Link href="/login" className={textLink}>Log in</Link>
              </div>
            </div>
          }
          current={
            <div className="pt-[clamp(36px,5vw,72px)] pr-[clamp(20px,3vw,48px)] pb-[clamp(28px,3vw,44px)] pl-[clamp(20px,5.5vw,80px)]">
              <Logo tone="dark" className="text-[26px]" />
              <p className="mt-3.5 mb-[clamp(36px,5vw,72px)] text-[17px] leading-normal text-secondary">
                One place to run your chapter. Made by Make It a Thing.
                <br />
                Independent, and not endorsed by any fraternity, sorority, council or school.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-1 text-base text-secondary">
                <span className="py-2 leading-[1.4]">© {thisYear} GreekDash. All rights reserved.</span>
                <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
                  <Link href="/privacy" className={navLink}>Privacy</Link>
                  <Link href="/terms" className={navLink}>Terms</Link>
                  <a href={`mailto:${CONTACT_EMAIL}`} className={navLink}>Contact</a>
                </nav>
              </div>
            </div>
          }
        />
      </footer>
    </div>
  );
}
