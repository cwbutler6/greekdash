import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Delete your account | GreekDash",
  description: "How to delete your GreekDash account and what happens to your information.",
};

/** Google Play asks for a page about this that anyone can open */
export default function DeleteAccountPage() {
  return (
    <LegalPage title="Delete your account" updated="December 31, 2026">
      <h2>In the GreekDash app</h2>
      <p>Open More, choose Delete account, and enter your password. It happens right away.</p>

      <h2>Without the app</h2>
      <p>
        Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address on your account and
        ask us to delete it.
      </p>

      <h2>What is deleted</h2>
      <ul>
        <li>Your name, email, password, photo and profile details.</li>
        <li>Your memberships, RSVPs and phone notifications.</li>
        <li>Your chapter and everything in it, if nobody else in it has an account.</li>
      </ul>

      <h2>What your chapter keeps</h2>
      <p>
        Records your chapter needs, such as dues, tickets, expenses, events and files, stay with the chapter. They
        say &quot;Deleted member&quot; in place of your name. Notes and history entries may still mention you.
      </p>
    </LegalPage>
  );
}
