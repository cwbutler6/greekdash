import { useState } from "react";
import { View } from "react-native";
import type { Due, MemberDue } from "@greekdash/shared/api";
import { currentDuesStatus, isOwed, totalOwed } from "@greekdash/shared/dues";
import { formatCurrency, formatDate, formatDay } from "@greekdash/shared/format";
import { Button } from "@/components/button";
import { Choices } from "@/components/choices";
import { DuesStatusLabel } from "@/components/dues-status";
import { FormError } from "@/components/field";
import { List, Row } from "@/components/list";
import { Empty, Loaded, Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { errorText } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { useAllDues, useMyDues, usePullToRefresh, useSetDueStatus } from "@/lib/queries";
import { useChapter } from "@/lib/session";
import { space } from "@/lib/theme";

export default function Dues() {
  const { isAdmin } = useChapter();
  const [view, setView] = useState<"chapter" | "mine">(isAdmin ? "chapter" : "mine");
  const mine = useMyDues();
  const all = useAllDues();
  const pull = usePullToRefresh(mine, ...(isAdmin ? [all] : []));

  return (
    <Screen {...pull}>
      {isAdmin && (
        <Choices
          label="Whose dues"
          options={[
            { value: "chapter", label: "Everyone" },
            { value: "mine", label: "Yours" },
          ]}
          value={view}
          onChange={setView}
        />
      )}
      {isAdmin && view === "chapter" ? (
        <Loaded query={all}>{(dues) => <ChapterDues dues={dues} />}</Loaded>
      ) : (
        <Loaded query={mine}>{(dues) => <MyDues dues={dues} />}</Loaded>
      )}
    </Screen>
  );
}

const paidOrDue = ({ paidAt, dueDate }: Due) => (paidAt ? `Paid ${formatDate(paidAt)}` : `Due ${formatDay(dueDate)}`);

function Total({ label, amount }: { label: string; amount: string }) {
  return (
    <View accessible>
      <Text variant="strong" muted>
        {label}
      </Text>
      <Text variant="amount">{amount}</Text>
    </View>
  );
}

function MyDues({ dues }: { dues: Due[] }) {
  if (dues.length === 0) return <Empty title="No dues yet">Dues show up here when an officer adds them.</Empty>;
  const owed = totalOwed(dues);
  return (
    <>
      <View style={{ gap: space.xs }}>
        <Total label={owed > 0 ? "You owe" : "Dues"} amount={owed > 0 ? formatCurrency(owed) : "Paid up"} />
        {owed > 0 && (
          <Text variant="small" muted>
            Pay the way your chapter collects dues. An officer marks it as paid.
          </Text>
        )}
      </View>
      <List>
        {dues.map((due) => (
          <Row
            key={due.id}
            title={due.duesPlan?.name ?? "Dues"}
            detail={`${formatCurrency(due.amount)}\n${paidOrDue(due)}`}
            end={<DuesStatusLabel status={currentDuesStatus(due)} />}
          />
        ))}
      </List>
    </>
  );
}

function ChapterDues({ dues }: { dues: MemberDue[] }) {
  const [show, setShow] = useState<"owed" | "settled">("owed");
  const [howMany, setHowMany] = useState(40);
  const setStatus = useSetDueStatus();
  if (dues.length === 0) return <Empty title="No dues yet">Set up dues on the website. They show up here.</Empty>;

  // Late ones first, then by name
  const late = (due: MemberDue) => Number(currentDuesStatus(due) === "OVERDUE");
  const shown = dues
    .filter((due) => isOwed(due) === (show === "owed"))
    .sort((a, b) => late(b) - late(a) || (a.user.name ?? "").localeCompare(b.user.name ?? ""));

  const change = async (due: MemberDue, status: "PAID" | "PENDING") => {
    const paid = status === "PAID";
    const yes = await confirm({
      title: paid ? "Mark as paid?" : "Mark as not paid?",
      message: `${due.user.name ?? "Member"}, ${formatCurrency(due.amount)}. This changes the chapter's records.`,
      action: paid ? "Mark as paid" : "Mark as not paid",
      destructive: !paid,
    });
    if (yes) setStatus.mutate({ id: due.id, status });
  };

  return (
    <>
      <Total label="Members owe" amount={formatCurrency(totalOwed(dues))} />
      <Choices
        label="Which dues"
        options={[
          { value: "owed", label: "Not paid" },
          { value: "settled", label: "Paid or waived" },
        ]}
        value={show}
        onChange={setShow}
      />
      <FormError message={setStatus.error && errorText(setStatus.error)} />
      {shown.length === 0 ? (
        <Empty title={show === "owed" ? "Everyone is paid up" : "Nobody has paid yet"} />
      ) : (
        <List>
          {shown.slice(0, howMany).map((due) => {
            const busy = setStatus.isPending && setStatus.variables.id === due.id;
            const status = currentDuesStatus(due);
            return (
              <Row
                key={due.id}
                title={due.user.name ?? due.user.email ?? "Member"}
                detail={`${due.duesPlan?.name ?? "Dues"}, ${formatCurrency(due.amount)}\n${paidOrDue(due)}`}
                end={
                  due.status === "WAIVED" ? undefined : (
                    <Button
                      label={isOwed(due) ? "Mark as paid" : "Undo"}
                      kind={isOwed(due) ? "outline" : "plain"}
                      busy={busy}
                      onPress={() => change(due, isOwed(due) ? "PAID" : "PENDING")}
                    />
                  )
                }
                // The list already says paid or not paid, so only the odd ones out get a label
                below={status === "OVERDUE" || status === "WAIVED" ? <DuesStatusLabel status={status} /> : undefined}
              />
            );
          })}
        </List>
      )}
      {shown.length > howMany && (
        <Button label="Show more" kind="outline" onPress={() => setHowMany(howMany + 40)} />
      )}
    </>
  );
}
