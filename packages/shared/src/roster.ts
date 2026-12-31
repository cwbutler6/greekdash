/** Someone an officer added to the member list who hasn't signed up yet */
export interface ListedPerson {
  id: string;
  name: string | null;
  contactEmail: string | null;
}

/** The person on the list with the same email as someone asking to join, if there is one */
export function findListed(listed: ListedPerson[], email: string | null | undefined): ListedPerson | undefined {
  return listed.find(({ contactEmail }) => contactEmail && contactEmail === email?.toLowerCase());
}

/** What to tell an officer when linking someone left them with two dues for one plan */
export function repeatedDuesMessage(plans: string[]): string {
  return `They now have more than one due for ${plans.join(", ")}. Check the Dues page and delete any you don't need.`;
}
