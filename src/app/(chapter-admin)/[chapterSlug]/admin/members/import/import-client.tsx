'use client';

import { type ChangeEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { NewMemberDuesCheckbox } from '@/components/members/new-member-dues-checkbox';
import {
  type ColumnMap,
  type ImportField,
  type ReviewedRow,
  type RowStatus,
  IMPORT_FIELDS,
  MAX_IMPORT_ROWS,
  guessColumns,
  rowsToPeople,
} from '@/lib/member-import';
import { decodeText, parseCsv } from '@/lib/utils/csv-read';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const LEAVE_OUT = 'leave-out';

type PreviewRow = Omit<ReviewedRow, 'person'>;

const STATUS: Record<RowStatus, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  add: { label: 'Will be added', variant: 'default' },
  check: { label: 'Your call', variant: 'outline' },
  skip: { label: 'Skipped', variant: 'secondary' },
  problem: { label: 'Needs fixing', variant: 'destructive' },
};

async function readFile(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = await readSheet(file);
    return rows.map((row) =>
      row.map((cell) => {
        if (cell === null || cell === undefined) return '';
        // Only a graduation year could be a date here, so the year is the useful part
        return cell instanceof Date ? String(cell.getUTCFullYear()) : String(cell);
      })
    );
  }
  return parseCsv(decodeText(await file.arrayBuffer()));
}

export default function ImportClient({ chapterSlug, newMemberPlans }: { chapterSlug: string; newMemberPlans: string[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<string[][]>([]);
  // Lines above the first row we use, so row numbers match the spreadsheet
  const [skippedAbove, setSkippedAbove] = useState(0);
  const [source, setSource] = useState('');
  const [columns, setColumns] = useState<ColumnMap>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [pasted, setPasted] = useState('');
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [allowed, setAllowed] = useState<Set<number>>(new Set());
  const [giveDues, setGiveDues] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const people = useMemo(() => rowsToPeople(rows, columns, hasHeader), [rows, columns, hasHeader]);
  const hasName = columns.some((field) => field === 'name' || field === 'firstName' || field === 'lastName');

  const open = (read: string[][], from: string) => {
    const filled = read.filter((row) => row.some((cell) => cell.trim()));
    if (filled.length === 0) {
      setError('We found nothing in there. Check the file and try again.');
      return;
    }
    const width = Math.max(...read.map((row) => row.length));
    const even = read.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ''));
    // Some lists have a title above the column names, so start at the names
    const headerAt = even.slice(0, 10).findIndex((row) => guessColumns(row).filter(Boolean).length >= 2);
    const start = headerAt === -1 ? even.findIndex((row) => row.some((cell) => cell.trim())) : headerAt;
    const guessed = guessColumns(even[start]);
    const named = guessed.some(Boolean);
    if (!named) {
      const emailColumn = even[start].findIndex((cell) => cell.includes('@'));
      if (emailColumn !== -1) guessed[emailColumn] = 'email';
    }
    setSkippedAbove(start);
    setRows(even.slice(start));
    setColumns(guessed);
    setHasHeader(named);
    setSource(from);
    setPreview(null);
    setError(null);
  };

  const pickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // So picking the same file again after a fix works
    if (!file) return;
    if (!/\.(xlsx|csv|tsv|txt)$/i.test(file.name)) {
      setError('Pick an Excel file (.xlsx) or a CSV file. For an older .xls file, open it in Excel and save it as .xlsx first.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('That file is over 5 MB. Copy just the member list into a new file and try again.');
      return;
    }
    setIsBusy(true);
    try {
      open(await readFile(file), file.name);
    } catch (err) {
      console.error('Could not read the spreadsheet:', err);
      setError("We couldn't read that file. Try saving it as a CSV, or copy the rows and paste them below.");
    } finally {
      setIsBusy(false);
    }
  };

  const setColumn = (index: number, value: string) => {
    const field = value === LEAVE_OUT ? null : (value as ImportField);
    // A field comes from one column, so picking it here takes it off any other
    setColumns(columns.map((current, i) => (i === index ? field : current === field ? null : current)));
  };

  const send = async (body: object) => {
    const response = await fetch(`/api/chapters/${chapterSlug}/members/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  };

  const run = async (work: () => Promise<void>) => {
    if (isBusy) return;
    setIsBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const numbered = () => people.map((row) => ({ ...row, line: row.line + skippedAbove }));

  const review = () =>
    run(async () => {
      if (people.length > MAX_IMPORT_ROWS) {
        throw new Error(`This list has ${people.length} people. Import up to ${MAX_IMPORT_ROWS} at a time.`);
      }
      const data = await send({ preview: true, rows: numbered() });
      setAllowed(new Set());
      setPreview(data.rows);
    });

  const toImport = (preview ?? []).filter(
    ({ status, line }) => status === 'add' || (status === 'check' && allowed.has(line))
  );

  const save = () =>
    run(async () => {
      const lines = new Set(toImport.map(({ line }) => line));
      const data = await send({
        preview: false,
        giveDues: giveDues && newMemberPlans.length > 0,
        rows: numbered()
          .filter(({ line }) => lines.has(line))
          .map((row) => ({ ...row, allowSameName: allowed.has(row.line) })),
      });
      toast.success(`${data.addedCount} ${data.addedCount === 1 ? 'person' : 'people'} added to your member list`);
      if (data.skippedCount > 0) toast.warning(`${data.skippedCount} skipped, because your list changed a moment ago`);
      if (!data.duesGiven) toast.error("Their dues couldn't all be added. Check the Dues page.");
      router.push(`/${chapterSlug}/admin/members`);
    });

  const startOver = () => {
    setRows([]);
    setPreview(null);
    setError(null);
  };

  const errorLine = error && <p role="alert" className="text-sm text-red-600">{error}</p>;

  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>1. Pick your list</CardTitle>
          <CardDescription>
            One person per row. We look for name, email, phone, graduation year, major and line name. Only the
            name is needed, and other columns are left out.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="member-file">Excel (.xlsx) or CSV file</Label>
            <Input id="member-file" type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={pickFile} disabled={isBusy} />
            <p className="text-sm text-muted-foreground">
              In Google Sheets, use File, Download. For an Excel file with several sheets, we read the first one.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="member-paste">Or copy the rows from your spreadsheet and paste them here</Label>
            <Textarea
              id="member-paste"
              rows={6}
              value={pasted}
              onChange={(event) => setPasted(event.target.value)}
              placeholder={'Name\tEmail\tPhone'}
            />
            <Button variant="outline" onClick={() => open(parseCsv(pasted), 'the rows you pasted')} disabled={!pasted.trim() || isBusy}>
              Use these rows
            </Button>
          </div>
          {errorLine}
        </CardContent>
      </Card>
    );
  }

  if (!preview) {
    const example = rows[hasHeader ? 1 : 0] ?? [];
    return (
      <Card>
        <CardHeader>
          <CardTitle>2. Check the columns</CardTitle>
          <CardDescription>
            {people.length} {people.length === 1 ? 'person' : 'people'} in {source}. Tell us what each column holds.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-2">
            <Checkbox id="has-header" checked={hasHeader} onCheckedChange={(value) => setHasHeader(value === true)} />
            <label htmlFor="has-header" className="text-sm">The first row is column names, not a person</label>
          </div>
          <ul className="divide-y rounded-md border">
            {columns.map((field, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0 break-words">
                  <p id={`column-${index}`} className="text-sm font-medium">
                    {(hasHeader && rows[0][index].trim()) || `Column ${index + 1}`}
                  </p>
                  <p className="text-sm text-muted-foreground">{example[index]?.trim() ? `Like "${example[index].trim()}"` : 'Empty in the first row'}</p>
                </div>
                <Select value={field ?? LEAVE_OUT} onValueChange={(value) => setColumn(index, value)}>
                  <SelectTrigger className="w-44" aria-labelledby={`column-${index}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={LEAVE_OUT}>Leave out</SelectItem>
                    {IMPORT_FIELDS.map(({ key, label }) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
          {!hasName && <p className="text-sm">Pick the column that holds names to continue.</p>}
          {errorLine}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={startOver} disabled={isBusy}>Pick another list</Button>
            <Button onClick={review} disabled={!hasName || people.length === 0 || isBusy}>
              {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Check the list
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const count = (status: RowStatus) => preview.filter((row) => row.status === status).length;
  // Rows that need a look come first
  const order: RowStatus[] = ['problem', 'check', 'skip', 'add'];
  const sorted = [...preview].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.line - b.line);

  return (
    <Card>
      <CardHeader>
        <CardTitle>3. Look it over</CardTitle>
        <CardDescription>
          {[
            `${count('add')} ready to add`,
            count('check') && `${count('check')} with a name you already have`,
            count('skip') && `${count('skip')} skipped`,
            count('problem') && `${count('problem')} to fix in your spreadsheet`,
          ].filter(Boolean).join(', ')}
          . Nothing is saved yet.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="max-h-[60vh] overflow-y-auto rounded-md border">
          <Table stackOnPhone>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Row</TableHead>
                <TableHead>What happens</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map(({ line, status, reason, name, email }) => (
                <TableRow key={line}>
                  <TableCell className="font-medium">{name || 'No name'}</TableCell>
                  <TableCell data-label="Email">{email || 'No email'}</TableCell>
                  <TableCell data-label="Row">{line}</TableCell>
                  <TableCell data-label="What happens" className="whitespace-normal">
                    <div className="max-md:text-right">
                      <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
                      {reason && <p className="mt-1 text-sm text-muted-foreground">{reason}</p>}
                      {status === 'check' && (
                        <div className="mt-1 flex items-center gap-2 max-md:justify-end">
                          <Checkbox
                            id={`allow-${line}`}
                            checked={allowed.has(line)}
                            onCheckedChange={(value) => {
                              const next = new Set(allowed);
                              if (value === true) next.add(line);
                              else next.delete(line);
                              setAllowed(next);
                            }}
                          />
                          <label htmlFor={`allow-${line}`} className="text-sm">A different person, so add them</label>
                        </div>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <NewMemberDuesCheckbox planNames={newMemberPlans} checked={giveDues} onChange={setGiveDues} />
        {errorLine}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { setPreview(null); setError(null); }} disabled={isBusy}>
            Back
          </Button>
          {toImport.length > 0 ? (
            <Button onClick={save} disabled={isBusy}>
              {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
              Add {toImport.length} {toImport.length === 1 ? 'person' : 'people'}
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href={`/${chapterSlug}/admin/members`}>Nobody to add. Back to members</Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
