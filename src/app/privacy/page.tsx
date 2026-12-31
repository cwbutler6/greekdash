import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Privacy Policy | GreekDash",
  description: "What GreekDash collects, why, and how to have it deleted.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 31, 2026">
      <p>
        GreekDash is run by Make It a Thing. This page says what we collect, why
        we collect it, who can see it and how to have it deleted.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>Your name, email address and password. We store the password in scrambled form, not as you typed it.</li>
        <li>Your name, email address and picture from Google, if you sign in with Google.</li>
        <li>Profile details you or your chapter add, such as phone number, photo, school, major, graduation year and initiation date.</li>
        <li>What you do in your chapter: memberships, RSVPs, files, pictures, messages, dues and expense records.</li>
        <li>
          What a chapter&apos;s officers add about their members, such as a name, email, phone number and dues records.
          They can do this before a member signs up.
        </li>
        <li>The names and email address given when someone gets tickets to a chapter&apos;s event.</li>
        <li>What you type into a chapter&apos;s contact form.</li>
        <li>An address for your phone, if you turn on notifications in the GreekDash app. We delete it when you turn them off or sign out.</li>
        <li>
          A count of recent password tries, kept with a scrambled form of the email and network address used. It stops
          people from guessing passwords.
        </li>
        <li>Basic page visit counts and error reports. We use these to find and fix problems.</li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li>Members of your chapter can see the member list and what is shared in the chapter.</li>
        <li>Your chapter&apos;s admins can see and manage member details, dues records and the activity log.</li>
        <li>Anyone can see what your chapter puts on its public page.</li>
        <li>We can see it when we need to run the service or help you.</li>
      </ul>
      <p>We do not sell your information.</p>

      <h2>Companies that help us run GreekDash</h2>
      <p>
        These companies handle some information for us: Vercel (hosting and visit
        counts), Supabase (database), Cloudflare (files), Resend (email),
        Sentry (error reports), Google (sign-in) and Stripe
        (payments, when they are turned on). If you turn on phone notifications,
        they go through Expo and then Apple or Google to reach your phone.
      </p>
      <p>
        If you pay a chapter online, you give your card details to Stripe, not
        to us. We send Stripe your email address, what you are paying for and the
        amount. The chapter can see your payment in its Stripe account.
      </p>

      <h2>Texts and emails</h2>
      <p>
        If you add a phone number, your chapter may text you through GreekDash.
        You can turn texts off in your profile or reply STOP.
      </p>

      <h2>Keeping and deleting your information</h2>
      <p>
        We keep your information while your account or chapter is active. You can{" "}
        <Link href="/delete-account">delete your account</Link> yourself in the app. To get a
        copy or fix a mistake, email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Your chapter may
        need to keep some records, such as dues it has collected.
      </p>

      <h2>Age</h2>
      <p>GreekDash is not meant for children under 13.</p>

      <h2>Changes</h2>
      <p>If we change this page, we will update the date at the top.</p>
    </LegalPage>
  );
}
