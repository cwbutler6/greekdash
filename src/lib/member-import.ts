import { z } from 'zod';

/** Reading a spreadsheet of members and deciding what to do with each row. No database here. */

export const MAX_IMPORT_ROWS = 1000;

const optionalText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} is longer than ${max} characters`).nullish().transform((v) => v || null);

export const rosterPersonSchema = z.object({
  name: z.string({ required_error: 'Name is missing' }).trim().min(1, 'Name is missing').max(100, 'Name is longer than 100 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'Email is too long')
    .refine((v) => !v || z.string().email().safeParse(v).success, "That email address doesn't look right")
    .nullish()
    .transform((v) => v || null),
  phone: optionalText('Phone', 30),
  gradYear: z
    .string()
    .trim()
    .refine((v) => !v || (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= 2100), 'Graduation year should have 4 digits, like 2026')
    .nullish()
    .transform((v) => (v ? Number(v) : null)),
  major: optionalText('Major', 100),
  lineName: optionalText('Line name', 100),
});

export type RosterPersonInput = z.input<typeof rosterPersonSchema>;
export type RosterPerson = z.output<typeof rosterPersonSchema>;

export const IMPORT_FIELDS = [
  { key: 'name', label: 'Full name' },
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'gradYear', label: 'Graduation year' },
  { key: 'major', label: 'Major' },
  { key: 'lineName', label: 'Line name' },
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number]['key'];
/** Which field each column holds, or null for a column to leave out */
export type ColumnMap = (ImportField | null)[];

const COLUMN_NAMES: Record<ImportField, string[]> = {
  name: ['name', 'fullname', 'membername', 'member', 'brother', 'soror', 'sister'],
  firstName: ['firstname', 'first', 'givenname'],
  lastName: ['lastname', 'last', 'surname', 'familyname'],
  email: ['email', 'emailaddress', 'personalemail', 'mail', 'emails'],
  phone: ['phone', 'phonenumber', 'cell', 'cellphone', 'mobile', 'mobilephone', 'cellnumber', 'mobilenumber', 'telephone'],
  gradYear: ['graduationyear', 'gradyear', 'yearofgraduation', 'classyear', 'classof'],
  major: ['major', 'fieldofstudy'],
  lineName: ['linename'],
};

/** Matches column names to fields. A field is used once: the first column that fits gets it. */
export function guessColumns(headers: string[]): ColumnMap {
  const used = new Set<ImportField>();
  return headers.map((header) => {
    const plain = header.toLowerCase().replace(/[^a-z]/g, '');
    const field = IMPORT_FIELDS.find(({ key }) => !used.has(key) && COLUMN_NAMES[key].includes(plain));
    if (!field) return null;
    used.add(field.key);
    return field.key;
  });
}

/** "Lee, Sam" is how many rosters list people. "Sam Lee, Jr." is not that. */
function readName(name: string): string {
  const parts = name.split(',').map((part) => part.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return name.trim();
  if (/^(jr|sr|ii|iii|iv|v|esq|phd|md|dds|jd|mba|cpa)\.?$/i.test(parts[1].replace(/\./g, ''))) return name.trim();
  return `${parts[1]} ${parts[0]}`;
}

export interface SheetRow {
  /** The row's number in the person's own spreadsheet */
  line: number;
  person: RosterPersonInput;
}

export function rowsToPeople(rows: string[][], columns: ColumnMap, hasHeader: boolean): SheetRow[] {
  return rows.flatMap((cells, index) => {
    if ((hasHeader && index === 0) || cells.every((cell) => !cell.trim())) return [];
    const value = (field: ImportField) => {
      const column = columns.indexOf(field);
      return column === -1 ? '' : (cells[column] ?? '').trim();
    };
    const name = readName(value('name')) || [value('firstName'), value('lastName')].filter(Boolean).join(' ');
    return [{
      line: index + 1,
      person: {
        name,
        email: value('email'),
        phone: value('phone'),
        gradYear: value('gradYear'),
        major: value('major'),
        lineName: value('lineName'),
      },
    }];
  });
}

export interface KnownMember {
  name: string | null;
  email: string | null;
  hasAccount: boolean;
  isPending: boolean;
  isActive: boolean;
}

/**
 * add: ready. check: same name as someone else, so an officer decides.
 * skip: already here. problem: something to fix in the spreadsheet.
 */
export type RowStatus = 'add' | 'check' | 'skip' | 'problem';

export interface ReviewedRow {
  line: number;
  status: RowStatus;
  reason: string | null;
  name: string;
  email: string | null;
  person: RosterPerson | null;
}

const sameName = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim();

function alreadyHere(member: KnownMember): string {
  if (member.isPending) return 'Already asked to join. Approve them on the Pending Members page.';
  if (!member.isActive) return 'Already on your member list, but deactivated';
  return member.hasAccount ? 'Already a member' : 'Already on your member list';
}

export function reviewRows(rows: SheetRow[], members: KnownMember[]): ReviewedRow[] {
  const byEmail = new Map(members.flatMap((m) => (m.email ? [[m.email.toLowerCase(), m] as const] : [])));
  const names = new Set(members.flatMap((m) => (m.name ? [sameName(m.name)] : [])));
  const emailLines = new Map<string, number>();
  const nameLines = new Map<string, number>();

  return rows.map(({ line, person: raw }) => {
    const parsed = rosterPersonSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        line,
        status: 'problem',
        reason: parsed.error.issues[0].message,
        name: raw.name ?? '',
        email: raw.email || null,
        person: null,
      };
    }
    const person = parsed.data;
    const result = (status: RowStatus, reason: string | null): ReviewedRow => ({
      line, status, reason, name: person.name, email: person.email, person,
    });

    if (person.email) {
      const member = byEmail.get(person.email);
      if (member) return result('skip', alreadyHere(member));
      const earlier = emailLines.get(person.email);
      if (earlier) return result('skip', `Same email as row ${earlier}`);
      emailLines.set(person.email, line);
    }
    const name = sameName(person.name);
    const earlierName = nameLines.get(name);
    if (!earlierName) nameLines.set(name, line);
    if (names.has(name)) return result('check', 'Same name as someone already on your member list');
    if (earlierName) return result('check', `Same name as row ${earlierName}`);
    return result('add', null);
  });
}
