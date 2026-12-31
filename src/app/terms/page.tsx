import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/contact";
import { ONLINE_DUES_ENABLED } from "@/lib/online-dues-flag";

export const metadata: Metadata = {
  title: "Terms of Service | GreekDash",
  description: "The rules for using GreekDash.",
};

/** Shown once chapters can take dues and ticket money online */
function OnlinePaymentTerms() {
  return (
    <>
      <h2>Paying your chapter online</h2>
      <p>
        Some chapters let you pay dues or buy event tickets online. When you do,
        you are paying the chapter, not GreekDash.
      </p>
      <ul>
        <li>Stripe, a payment company, handles the payment. We never see or store your full card number.</li>
        <li>The money goes to the chapter&apos;s own Stripe account. GreekDash does not hold it.</li>
        <li>The chapter sets its prices and decides on refunds. Ask the chapter if you want your money back or something looks wrong.</li>
      </ul>

      <h2>If your chapter takes payments</h2>
      <ul>
        <li>The chapter needs its own Stripe account and must agree to Stripe&apos;s terms. Only connect an account you are allowed to manage for the chapter.</li>
        <li>You let us set up payment pages in that account for your dues and tickets. We and Stripe share the details needed to do that and to keep your records right.</li>
        <li>Stripe takes its fee from the chapter&apos;s money. GreekDash does not take a cut. If that ever changes, we will tell chapters first.</li>
        <li>The chapter is responsible for its prices, refunds, disputed payments, taxes, and any rules set by its own organization.</li>
        <li>The chapter can stop at any time. Email us and we will turn online payments off for it.</li>
      </ul>
    </>
  );
}

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 31, 2026">
      <p>
        GreekDash is run by Make It a Thing. By using it, you agree to these
        terms.
      </p>

      <h2>An early product</h2>
      <p>
        GreekDash is still being tested. Things may change, break or be removed.
        Keep your own copy of any record your chapter can&apos;t afford to lose.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give us correct details and keep your password to yourself.</li>
        <li>If you set up a chapter, you confirm that you are allowed to act for it.</li>
        <li>Chapter admins decide who joins, and are responsible for what the chapter posts.</li>
      </ul>

      <h2>What you put on GreekDash</h2>
      <p>
        You and your chapter own what you add. You let us store it and show it to
        the people you choose, so that the service works. Only add names, logos
        and pictures you have the right to use.
      </p>

      <h2>What isn&apos;t allowed</h2>
      <ul>
        <li>Breaking the law, hazing, harassment or threats.</li>
        <li>Sharing someone&apos;s private information without their permission.</li>
        <li>Trying to get into another chapter&apos;s information, or to break the service.</li>
      </ul>

      {ONLINE_DUES_ENABLED ? (
        <OnlinePaymentTerms />
      ) : (
        <>
          <h2>Payments</h2>
          <p>Online payments are turned off right now. GreekDash does not hold money for chapters.</p>
        </>
      )}
      <h2>Paid GreekDash plans</h2>
      <p>Paid plans are turned off right now, so nobody pays GreekDash.</p>

      <h2>Not connected to any organization</h2>
      <p>
        GreekDash is independent. It is not part of, or endorsed by, any
        fraternity, sorority, council or school.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop at any time. We may close an account that breaks these
        terms.
      </p>

      <h2>Limits</h2>
      <p>
        GreekDash is provided as it is, without promises that it will always be
        available or free of mistakes. As far as the law allows, we are not
        responsible for losses that come from using it.
      </p>

      <h2>Questions</h2>
      <p>
        Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
