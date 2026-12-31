import { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireChapterAdmin } from "@/lib/auth";
import { getChangeHistory, isChangeArea, type FieldChange } from "@/lib/change-history";
import { HistoryFilters } from "./history-filters";

export const metadata: Metadata = { title: "Change History - GreekDash" };

const PAGE_SIZE = 50;

function parseDate(value?: string | string[]) {
  const date = typeof value === "string" ? new Date(value) : undefined;
  return date && !isNaN(date.getTime()) ? date : undefined;
}

function ChangeLine({ change: { field, from, to } }: { change: FieldChange }) {
  return (
    <li>
      <span className="font-medium">{field}:</span>{" "}
      {from !== null && to !== null ? (
        <>{from} <span aria-hidden="true">→</span><span className="sr-only">changed to</span> {to}</>
      ) : to !== null ? (
        to
      ) : (
        `was ${from}`
      )}
    </li>
  );
}

export default async function ChangeHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterSlug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { chapterSlug } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const area = isChangeArea(query.area) ? query.area : undefined;
  const from = parseDate(query.from);
  const to = parseDate(query.to);
  const { entries, total, page, totalPages } = await getChangeHistory({
    chapterId: chapter.id,
    area,
    search,
    from,
    to,
    page: parseInt(String(query.page), 10) || 1,
    pageSize: PAGE_SIZE,
  });
  const filtered = !!(search || area || from || to);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Change History"
        description="Who changed dues, expenses, budgets, donations and member roles, and when. Nobody can edit or delete an entry in GreekDash."
      />
      <Card>
        <CardContent className="space-y-4">
          <HistoryFilters />
          {entries.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              {filtered
                ? "Nothing matches. Try a different name or a wider range of dates."
                : "No changes yet. The next time someone marks dues as paid, edits an expense or changes a role, it shows up here."}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {total} {total === 1 ? "change" : "changes"}
              </p>
              <Table stackOnPhone>
                <TableHeader>
                  <TableRow>
                    <TableHead>What changed</TableHead>
                    <TableHead>Who did it</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-normal align-top [overflow-wrap:anywhere]">
                        {/* One block, so the details stay under the sentence on a phone */}
                        <div>
                          <p className="font-medium">{entry.summary}</p>
                          {(entry.changes || entry.note) && (
                            <ul className="mt-1 space-y-0.5 font-normal text-muted-foreground">
                              {((entry.changes ?? []) as FieldChange[]).map((change, i) => (
                                <ChangeLine key={i} change={change} />
                              ))}
                              {entry.note && <ChangeLine change={{ field: "Note", from: null, to: entry.note }} />}
                            </ul>
                          )}
                        </div>
                      </TableCell>
                      <TableCell data-label="Who did it" className="align-top">{entry.actorName}</TableCell>
                      <TableCell data-label="When" className="align-top whitespace-nowrap">
                        <LocalTime date={entry.createdAt} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
          {totalPages > 1 && (
            <Pagination currentPage={page} totalPages={totalPages} baseUrl={`/${chapterSlug}/admin/history`} />
          )}
          <p className="text-sm text-muted-foreground">
            History starts when this page was added to GreekDash. Changes made before then aren&apos;t listed.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
